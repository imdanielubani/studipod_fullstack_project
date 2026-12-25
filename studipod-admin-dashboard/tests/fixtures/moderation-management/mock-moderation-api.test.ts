import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import {
  MODERATION_ERROR_CODES as CODES,
  caseDetailSchema,
  type ModerationApi,
} from '@/features/moderation-management/api/contract';
import {
  MOCK_MODERATION_CODE,
  createMockModerationApi,
} from '@tests/fixtures/moderation-management/mock-moderation-api';

const make = () => createMockModerationApi({ latencyMs: 0 });

async function caseByNumber(api: ModerationApi, number: string) {
  const page = await api.listCases({
    tab: 'all',
    handledBy: 'anyone',
    status: 'open',
    search: number,
    page: 1,
  });
  return api.getCase(page.items[0]!.id);
}

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the call to fail');
}

describe('createMockModerationApi', () => {
  it('puts overdue and escalated reports first, then by severity', async () => {
    const api = make();
    const page = await api.listCases({
      tab: 'all',
      handledBy: 'anyone',
      status: 'open',
      search: '',
      page: 1,
    });
    expect(page.items[0]).toMatchObject({
      number: 'RPT-2047',
      status: 'escalated',
      isOverdue: true,
    });
    expect(page.counts.all).toBe(page.counts.users + page.counts.messages);
    const summary = await api.getSummary();
    expect(summary.open).toBe(page.total);
    expect(summary.overdue).toBe(1);
  });

  it('closes a dismissed report at once and keeps a warned one decided until Close', async () => {
    const api = make();
    const dismissed = await api.decide((await caseByNumber(api, 'RPT-2056')).id, {
      kind: 'dismiss',
      reasonCategory: 'spam',
      note: 'Not spam after all.',
    });
    expect(dismissed).toMatchObject({ status: 'closed', decision: { kind: 'dismiss' } });

    const target = await caseByNumber(api, 'RPT-2057');
    const warned = await api.decide(target.id, {
      kind: 'warn',
      reasonCategory: 'offensive',
      note: 'Rude, first time.',
    });
    expect(warned).toMatchObject({ status: 'decided' });
    const error = await errorOf(
      api.decide(target.id, { kind: 'warn', reasonCategory: 'offensive', note: 'Again please' }),
    );
    expect(isApiError(error) && error.code).toBe(CODES.alreadyDecided);
    expect(await api.close(target.id)).toMatchObject({ status: 'closed' });
  });

  it('asks for the emailed code to suspend and counts wrong codes', async () => {
    const api = make();
    const target = await caseByNumber(api, 'RPT-2059');
    const result = await api.decide(target.id, {
      kind: 'suspend',
      reasonCategory: 'harassment',
      note: 'Threats in three messages.',
    });
    if (!('challenge' in result)) throw new Error('Expected a challenge');
    const wrong = await errorOf(api.confirmChallenge(result.challenge.challengeId, '000000'));
    expect(isApiError(wrong) && wrong.meta).toEqual({ attemptsRemaining: 4 });
    const confirmed = await api.confirmChallenge(
      result.challenge.challengeId,
      MOCK_MODERATION_CODE,
    );
    expect(confirmed).toMatchObject({ case: { status: 'decided', decision: { kind: 'suspend' } } });
  });

  it('opens the reported messages for 30 minutes only after the code', async () => {
    const api = make();
    const target = await caseByNumber(api, 'RPT-2059');
    const denied = await errorOf(api.getMessages(target.id));
    expect(isApiError(denied) && denied.code).toBe(CODES.accessRequired);

    const { challenge } = await api.requestMessageAccess(target.id, 'Checking the threats.');
    const result = await api.confirmChallenge(challenge.challengeId, MOCK_MODERATION_CODE);
    if (!('access' in result)) throw new Error('Expected access');
    const minutes = (Date.parse(result.access.expiresAt) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(29);
    expect(minutes).toBeLessThanOrEqual(30);
    const read = await api.getMessages(target.id);
    expect(read.messages).toHaveLength(3);
    // Kept as reported: earlier versions of an edited message, and one the sender deleted.
    expect(read.messages[0]?.earlierVersions).toEqual([
      {
        text: 'Why did you leave the session? You’re wasting my time.',
        replacedAt: expect.any(String),
      },
    ]);
    expect(read.messages[1]?.deletedBySenderAt).toEqual(expect.any(String));
    expect(read.messages[2]).toMatchObject({
      editedAt: null,
      deletedBySenderAt: null,
      earlierVersions: [],
    });
    // A photo sent with a reported message comes with a link that ends with access.
    expect(read.messages[0]?.attachment).toBeNull();
    expect(read.messages[2]?.attachment).toMatchObject({
      kind: 'image',
      name: 'exam-timetable.png',
      downloadUrl: null,
      urlExpiresAt: result.access.expiresAt,
    });
    expect((await api.getCase(target.id)).access).not.toBeNull();

    await api.endMessageAccess(target.id);
    expect((await api.getCase(target.id)).access).toBeNull();
  });

  it('lets only someone other than the decider answer an appeal', async () => {
    const api = make();
    const { items } = await api.listAppeals({ status: 'waiting', search: '', page: 1 });
    const own = items.find((appeal) => !appeal.canAnswer)!;
    const other = items.find((appeal) => appeal.canAnswer)!;
    const refused = await errorOf(
      api.answerAppeal(own.id, { outcome: 'keep', note: 'Fair decision.' }),
    );
    expect(isApiError(refused) && refused.code).toBe(CODES.notAllowed);

    const answered = await api.answerAppeal(other.id, { outcome: 'change', note: 'New evidence.' });
    expect(answered).toMatchObject({ status: 'changed', canAnswer: false });
    expect(answered.decision.reversedAt).not.toBeNull();
  });

  it('opens a report from Blocks and lists people blocked by three or more', async () => {
    const api = make();
    const several = await api.listSeveralBlocks({ tab: 'several', search: '', page: 1 });
    expect(several.items.every((row) => row.blockedBy >= 3)).toBe(true);
    const withoutCase = several.items.find((row) => row.openCaseId === null)!;
    const row = await api.reportFromBlock({
      userId: withoutCase.person.id,
      reasonCategory: 'offensive',
      details: 'Blocked by several partners this month.',
    });
    expect(row).toMatchObject({ kind: 'user', status: 'submitted', severity: 'medium' });
    expect((await api.getUserModeration(withoutCase.person.id)).cases[0]?.id).toBe(row.id);
  });

  it('adds an admin report to an open case without counting a new reporter', async () => {
    const api = make();
    // A report about a profile, still under review.
    const before = await caseByNumber(api, 'RPT-2055');
    const row = await api.reportFromBlock({
      userId: before.subject.id,
      reasonCategory: 'other',
      details: 'Several partners blocked them this week.',
    });
    expect(row.id).toBe(before.id);
    const after = await api.getCase(before.id);
    expect(after.reportsCount).toBe(before.reportsCount + 1);
    expect(after.reportersCount).toBe(before.reportersCount);
    expect(after.timeline.at(-1)).toMatchObject({
      kind: 'reportAdded',
      actor: { type: 'admin', fullName: 'Daniel Ubani' },
    });
  });

  it('gives a case only blocks brought in the reason of the first report', async () => {
    const api = make();
    const before = await caseByNumber(api, 'RPT-2061');
    expect(before).toMatchObject({ reason: 'blocked', severity: 'high', repeatedBlocks: true });
    expect(before.blocks).toHaveLength(3);
    const row = await api.reportFromBlock({
      userId: before.subject.id,
      reasonCategory: 'fake',
      details: 'Three people blocked them this month.',
    });
    expect(row).toMatchObject({
      id: before.id,
      reason: 'fake',
      severity: 'high',
      blocksCount: 3,
      repeatedBlocks: true,
    });
  });

  it('opens a new case once the earlier one is decided', async () => {
    const api = make();
    const decided = await caseByNumber(api, 'RPT-2059');
    await api.decide(decided.id, {
      kind: 'warn',
      reasonCategory: 'harassment',
      note: 'First warning about messages.',
    });
    const row = await api.reportFromBlock({
      userId: decided.subject.id,
      reasonCategory: 'harassment',
      details: 'Blocked again after the warning.',
    });
    expect(row.id).not.toBe(decided.id);
    const created = await api.getCase(row.id);
    expect(created).toMatchObject({ reportsCount: 1, reportersCount: 0 });
    expect(created.timeline[0]?.actor).toMatchObject({ type: 'admin' });
  });

  it('finds a person by the usr_ short ID', async () => {
    const api = make();
    const target = await caseByNumber(api, 'RPT-2059');
    expect(target.subject.shortId).toBe(`usr_${target.subject.id.slice(-8)}`);
    const page = await api.listCases({
      tab: 'all',
      handledBy: 'anyone',
      status: 'open',
      search: target.subject.shortId,
      page: 1,
    });
    expect(page.items.map((item) => item.number)).toContain('RPT-2059');
  });
});

describe('study group reports', () => {
  it('names the study group a group chat report came from, and null otherwise', async () => {
    const api = make();
    const fromGroup = await caseByNumber(api, 'RPT-2057');
    expect(fromGroup.reports[0]).toMatchObject({
      source: 'groups',
      group: { id: expect.any(String), name: 'AWS Solutions Architect weekend sprint' },
    });
    const privateMessages = await caseByNumber(api, 'RPT-2059');
    expect(privateMessages.reports.every((report) => report.group === null)).toBe(true);
  });

  it('reads reports from older responses without a group', async () => {
    const item = await caseByNumber(make(), 'RPT-2057');
    const older = {
      ...item,
      reports: item.reports.map(({ group: _group, ...report }) => report),
    };
    expect(caseDetailSchema.parse(older).reports[0]?.group).toBeNull();
  });
});
