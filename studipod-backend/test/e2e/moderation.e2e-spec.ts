import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { caseNumber } from '../../src/modules/moderation/moderation.constants';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const SUPER = 'grace.hopper@studipod.com';
const SECOND = 'ada.lovelace@studipod.com';
const MODERATOR = 'katherine.johnson@studipod.com';
const VIEWER = 'dorothy.vaughan@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const NOTE = 'Repeated unwanted messages after being asked to stop.';
const DAY = 86_400_000;

jest.setTimeout(180_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
  origin = DASHBOARD_ORIGIN,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const web = (method: Method, path: string, token?: string, body?: object) =>
  call(method, path, token, body, WEBAPP_ORIGIN);
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: {
      code: string;
      meta?: Record<string, unknown>;
      details?: { field: string; issue: string }[];
    };
  }>().error;

interface Person {
  id: string;
  email: string;
  token: string;
}

interface CaseRow {
  id: string;
  number: string;
  kind: string;
  reason: string;
  severity: string;
  status: string;
  where: string;
  reportsCount: number;
  dueAt: string;
  blocksCount: number;
  repeatedBlocks: boolean;
  isOverdue: boolean;
  assignee: { id: string; fullName: string } | null;
  subject: { id: string; fullName: string; shortId: string; email: string; status: string };
}

interface CaseDetail extends CaseRow {
  reportersCount: number;
  blockersCount: number;
  blocks: {
    id: string;
    source: string;
    context: string | null;
    withReport: boolean;
    createdAt: string;
    unblockedAt: string | null;
  }[];
  repeatedBlocksAt: string | null;
  reports: { id: string; reason: string; details: string | null; source: string }[];
  evidence: { messages: { count: number; conversations: number } | null };
  decision: { id: string; kind: string; note: string; appeal: unknown } | null;
  escalation: { reason: string; sentBack: { advice: string } | null } | null;
  access: { expiresAt: string } | null;
  timeline: { kind: string; actor: { type: string; id: string | null; fullName: string | null } }[];
  can: { manage: boolean; decide: boolean; readMessages: boolean };
}

interface Challenge {
  challengeId: string;
  maskedEmail: string;
  codeExpiresAt: string;
  resendAvailableAt: string;
}

async function candidate(firstName: string, lastName: string): Promise<Person> {
  const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`;
  const user = await t.prisma.user.create({
    data: { email, firstName, lastName, emailVerifiedAt: new Date() },
  });
  const token = (await candidateSessions.start(user, CONTEXT, { persistent: true })).view
    .accessToken;
  return { id: user.id, email, token };
}

async function partners(first: Person, second: Person): Promise<void> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
}

async function signIn(email: string): Promise<string> {
  const challenge = await call('POST', '/admin/auth/sign-in', undefined, {
    email,
    password: PASSWORD,
  });
  const verified = await call('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  return data<{ accessToken: string }>(verified).accessToken;
}

async function admin(email: string, firstName: string, lastName: string, roles?: string[]) {
  const seeded = await seedAdministrator(t, {
    email,
    password: PASSWORD,
    firstName,
    lastName,
    ...(roles ? { roles } : {}),
  });
  return { id: seeded, token: await signIn(email) };
}

async function roleWith(key: string, permissions: string[]): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key },
    create: { key, name: key, description: 'Test' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({ where: { key: { in: permissions } } });
  await t.prisma.rolePermission.createMany({
    data: found.map((p) => ({ roleId: role.id, permissionId: p.id })),
  });
  return role.key;
}

/** The newest confirmation code emailed to an administrator. */
function actionCode(email: string): string {
  const code = t.email
    .to(email)
    .map((message) => /to confirm .+ is (\d{6})\./.exec(message.text)?.[1])
    .filter((value): value is string => value !== undefined)
    .at(-1);
  if (!code) throw new Error(`No confirmation code was emailed to ${email}`);
  return code;
}

function appealToken(email: string): string {
  const token = t.email
    .to(email)
    .map((message) => /appeal\?token=([A-Za-z0-9_-]+)/.exec(message.text)?.[1])
    .filter((value): value is string => value !== undefined)
    .at(-1);
  if (!token) throw new Error(`No appeal link was emailed to ${email}`);
  return token;
}

const subjects = (email: string) => t.email.to(email).map((message) => message.subject);

async function reportFromPartners(by: Person, about: Person, reason: string) {
  const response = await web('POST', '/partners/reports', by.token, {
    userId: about.id,
    reason,
    details: 'Please look at this.',
    alsoBlock: false,
  });
  expect(response.statusCode).toBe(204);
}

/** Amara reports two of Chidi's messages; returns the case id. */
async function messagesCase(amara: Person, chidi: Person): Promise<string> {
  await partners(amara, chidi);
  const conversation = data<{ id: string }>(
    await web('POST', '/messages/conversations', amara.token, { partnerId: chidi.id }),
  ).id;
  const sent: string[] = [];
  for (const text of ['You are useless', 'Nobody wants to study with you']) {
    const message = await web(
      'POST',
      `/messages/conversations/${conversation}/messages`,
      chidi.token,
      {
        text,
      },
    );
    sent.push(data<{ id: string }>(message).id);
  }
  const reported = await web('POST', '/messages/reports', amara.token, {
    conversationId: conversation,
    messageIds: sent,
    reason: 'harassment',
    details: 'He keeps insulting me.',
    alsoBlock: false,
  });
  expect(reported.statusCode).toBe(204);
  return (await t.prisma.moderationCase.findFirstOrThrow({ where: { kind: 'MESSAGES' } })).id;
}

const detail = async (token: string, id: string) =>
  data<CaseDetail>(await call('GET', `/admin/moderation/cases/${id}`, token));

async function decide(token: string, caseId: string, body: Record<string, unknown>) {
  return call('POST', `/admin/moderation/cases/${caseId}/decision`, token, {
    reasonCategory: 'harassment',
    note: NOTE,
    ...body,
  });
}

async function decideWithCode(
  email: string,
  token: string,
  caseId: string,
  body: Record<string, unknown>,
): Promise<CaseDetail> {
  const started = await decide(token, caseId, body);
  expect(started.statusCode).toBe(200);
  const { challenge } = data<{ challenge: Challenge }>(started);
  const confirmed = await call(
    'POST',
    `/admin/moderation/challenges/${challenge.challengeId}/confirm`,
    token,
    {
      code: actionCode(email),
    },
  );
  expect(confirmed.statusCode).toBe(200);
  return data<{ case: CaseDetail }>(confirmed).case;
}

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Reports become cases', () => {
  it('groups reports by person and kind, raising severity and pulling the due time in', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const bola = await candidate('Bola', 'Ade');
    const chidi = await candidate('Chidi', 'Obi');

    await reportFromPartners(amara, chidi, 'spam');
    const first = await t.prisma.moderationCase.findFirstOrThrow();
    expect(first).toMatchObject({ number: 2001, kind: 'USER', severity: 'LOW', reason: 'SPAM' });
    expect(first.dueAt.getTime() - first.createdAt.getTime()).toBe(48 * 3_600_000);

    await reportFromPartners(bola, chidi, 'harassment');
    expect(await t.prisma.moderationCase.count()).toBe(1);
    const raised = await t.prisma.moderationCase.findFirstOrThrow();
    expect(raised).toMatchObject({ severity: 'HIGH', reason: 'HARASSMENT' });
    expect(raised.dueAt.getTime()).toBeLessThan(first.dueAt.getTime());
    expect(await t.prisma.userReport.count({ where: { caseId: first.id } })).toBe(2);

    // A messages report is a different kind of case.
    await messagesCase(amara, chidi);
    expect(await t.prisma.moderationCase.count()).toBe(2);
  });
});

describe('Admin moderation', () => {
  it('needs moderation permissions', async () => {
    expect((await call('GET', '/admin/moderation/summary')).statusCode).toBe(401);
    const role = await roleWith('users-only', ['users.view']);
    const { token } = await admin(VIEWER, 'Dorothy', 'Vaughan', [role]);
    const refused = await call('GET', '/admin/moderation/summary', token);
    expect(refused.statusCode).toBe(403);
  });

  it('shows the queue and a case without naming reporters or showing message text', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const bola = await candidate('Bola', 'Ade');
    const chidi = await candidate('Chidi', 'Obi');
    const caseId = await messagesCase(amara, chidi);
    await reportFromPartners(bola, amara, 'spam');
    const { token } = await admin(SUPER, 'Grace', 'Hopper');

    expect(data(await call('GET', '/admin/moderation/summary', token))).toEqual({
      open: 2,
      assignedToMe: 0,
      notAssigned: 2,
      overdue: 0,
      appealsWaiting: 0,
    });
    const page = data<{ items: CaseRow[]; total: number; counts: Record<string, number> }>(
      await call('GET', '/admin/moderation/cases', token),
    );
    expect(page.counts).toEqual({ all: 2, users: 1, messages: 1 });
    expect(page.items.map((row) => [row.number, row.severity])).toEqual([
      ['RPT-2001', 'high'],
      ['RPT-2002', 'low'],
    ]);
    expect(page.items[0]).toMatchObject({
      kind: 'messages',
      where: 'privateMessages',
      status: 'submitted',
      reportsCount: 1,
      subject: { fullName: 'Chidi Obi', status: 'active' },
    });
    expect(page.items[0]?.subject.email).not.toContain('chidi.obi@');
    const shortId = page.items[0]!.subject.shortId;
    expect(shortId).toMatch(/^usr_[0-9a-f]{8}$/);
    const found = data<{ items: CaseRow[] }>(
      await call('GET', `/admin/moderation/cases?q=${shortId}`, token),
    );
    expect(found.items.map((row) => row.id)).toEqual([caseId]);
    const byNumber = data<{ items: CaseRow[] }>(
      await call('GET', '/admin/moderation/cases?q=RPT-2002&tab=users', token),
    );
    expect(byNumber.items.map((row) => row.number)).toEqual(['RPT-2002']);

    const view = await detail(token, caseId);
    expect(view).toMatchObject({
      reportersCount: 1,
      reports: [{ reason: 'harassment', details: 'He keeps insulting me.', source: 'messages' }],
      evidence: { messages: { count: 2, conversations: 1 } },
      access: null,
      can: { manage: true, decide: true, readMessages: true },
    });
    expect(view.timeline[0]).toEqual(
      expect.objectContaining({
        kind: 'submitted',
        actor: { type: 'candidate', id: null, fullName: null },
      }),
    );
    const raw = JSON.stringify(view);
    expect(raw).not.toContain(amara.id);
    expect(raw).not.toContain('Amara');
    expect(raw).not.toContain('You are useless');

    expect((await call('GET', '/admin/moderation/cases/nope', token)).statusCode).toBe(404);
    expect(errorOf(await call('GET', `/admin/moderation/cases/${amara.id}`, token)).code).toBe(
      'moderation.not_found',
    );
  });

  it('shows moderators earlier versions and messages (and files) the sender deleted for everyone', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const caseId = await messagesCase(amara, chidi);
    const { id: adminId, token } = await admin(SUPER, 'Grace', 'Hopper');
    const [first, second] = await t.prisma.message.findMany({
      where: { senderId: chidi.id },
      orderBy: { createdAt: 'asc' },
    });
    const conversationId = first?.conversationId ?? '';
    await t.prisma.messageAttachment.create({
      data: {
        messageId: second?.id ?? '',
        storageKey: `messages/${conversationId}/a.jpg`,
        kind: 'image',
        contentType: 'image/jpeg',
        fileName: 'photo.jpg',
        sizeBytes: 1200,
        width: 40,
        height: 30,
      },
    });
    // After the report, Chidi softens one message and deletes the other for everyone.
    const edited = await web(
      'PATCH',
      `/messages/conversations/${conversationId}/messages/${first?.id}`,
      chidi.token,
      { text: 'You are trying' },
    );
    expect(edited.statusCode).toBe(200);
    const deleted = await web(
      'DELETE',
      `/messages/conversations/${conversationId}/messages/${second?.id}/everyone`,
      chidi.token,
    );
    expect(deleted.statusCode).toBe(204);
    await t.prisma.messageAccessGrant.create({
      data: {
        caseId,
        administratorId: adminId,
        reason: 'Checking the report',
        expiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });

    const read = data<{
      messages: {
        text: string | null;
        editedAt: string | null;
        deletedBySenderAt: string | null;
        earlierVersions: { text: string; replacedAt: string }[];
        attachment: { kind: string; name: string; url: string | null } | null;
      }[];
    }>(await call('GET', `/admin/moderation/cases/${caseId}/messages`, token));
    expect(read.messages).toMatchObject([
      {
        text: 'You are trying',
        editedAt: expect.any(String) as string,
        deletedBySenderAt: null,
        earlierVersions: [{ text: 'You are useless', replacedAt: expect.any(String) as string }],
        attachment: null,
      },
      {
        text: 'Nobody wants to study with you',
        editedAt: null,
        deletedBySenderAt: expect.any(String) as string,
        earlierVersions: [],
        attachment: {
          kind: 'image',
          name: 'photo.jpg',
          url: expect.stringContaining(`messages/${conversationId}/a.jpg`) as string,
        },
      },
    ]);
  });

  it('opens reported messages only with a reason and a code, for 30 minutes, and tells other Super Admins', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const caseId = await messagesCase(amara, chidi);
    const { token } = await admin(SUPER, 'Grace', 'Hopper');
    await admin(SECOND, 'Ada', 'Lovelace');
    const role = await roleWith('moderator', [
      'moderation.view',
      'moderation.manage',
      'users.view',
    ]);
    const moderator = await admin(MODERATOR, 'Katherine', 'Johnson', [role]);

    const locked = await call('GET', `/admin/moderation/cases/${caseId}/messages`, token);
    expect(locked.statusCode).toBe(403);
    expect(errorOf(locked).code).toBe('moderation.access_required');
    const noPermission = await call(
      'POST',
      `/admin/moderation/cases/${caseId}/message-access`,
      moderator.token,
      {
        reason: 'Checking before deciding.',
      },
    );
    expect(noPermission.statusCode).toBe(403);
    expect((await detail(moderator.token, caseId)).can.readMessages).toBe(false);

    const asked = await call('POST', `/admin/moderation/cases/${caseId}/message-access`, token, {
      reason: 'Checking before deciding.',
    });
    expect(asked.statusCode).toBe(200);
    const { challenge } = data<{ challenge: Challenge }>(asked);
    expect(challenge.maskedEmail).not.toContain('grace.hopper');
    const wrong = await call(
      'POST',
      `/admin/moderation/challenges/${challenge.challengeId}/confirm`,
      token,
      {
        code: actionCode(SUPER) === '000000' ? '111111' : '000000',
      },
    );
    expect(errorOf(wrong).code).toBe('CODE_INCORRECT');
    const confirmed = await call(
      'POST',
      `/admin/moderation/challenges/${challenge.challengeId}/confirm`,
      token,
      {
        code: actionCode(SUPER),
      },
    );
    expect(confirmed.statusCode).toBe(200);
    const { access } = data<{ access: { expiresAt: string } }>(confirmed);
    expect(new Date(access.expiresAt).getTime() - Date.now()).toBeGreaterThan(29 * 60_000);

    const read = data<{ messages: { text: string; from: { fullName: string } }[] }>(
      await call('GET', `/admin/moderation/cases/${caseId}/messages`, token),
    );
    expect(read.messages.map((m) => [m.from.fullName, m.text])).toEqual([
      ['Chidi Obi', 'You are useless'],
      ['Chidi Obi', 'Nobody wants to study with you'],
    ]);
    expect(subjects(SECOND)).toEqual(
      expect.arrayContaining([expect.stringContaining('opened reported messages on RPT-2001')]),
    );
    expect(subjects(MODERATOR).some((s) => s.includes('reported messages'))).toBe(false);
    expect((await detail(token, caseId)).access).toEqual({ expiresAt: access.expiresAt });
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.moderation.messages_opened' } }),
    ).toBe(1);

    expect(
      (await call('DELETE', `/admin/moderation/cases/${caseId}/message-access`, token)).statusCode,
    ).toBe(204);
    expect(
      (await call('GET', `/admin/moderation/cases/${caseId}/messages`, token)).statusCode,
    ).toBe(403);
    const kinds = (await detail(token, caseId)).timeline.map((step) => step.kind);
    expect(kinds).toEqual(['submitted', 'accessOpened', 'accessEnded']);
  });

  it('assigns, escalates to a Super Admin and sends back', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await reportFromPartners(amara, chidi, 'offensive');
    const caseId = (await t.prisma.moderationCase.findFirstOrThrow()).id;
    const boss = await admin(SUPER, 'Grace', 'Hopper');
    const role = await roleWith('moderator', ['moderation.view', 'moderation.manage']);
    const moderator = await admin(MODERATOR, 'Katherine', 'Johnson', [role]);

    const assignees = data<{ fullName: string }[]>(
      await call('GET', '/admin/moderation/assignees', boss.token),
    );
    expect(assignees.map((a) => a.fullName).sort()).toEqual(['Grace Hopper', 'Katherine Johnson']);
    const assigned = data<CaseDetail>(
      await call('POST', `/admin/moderation/cases/${caseId}/assign`, boss.token, {
        administratorId: moderator.id,
      }),
    );
    expect(assigned).toMatchObject({
      status: 'underReview',
      assignee: { fullName: 'Katherine Johnson' },
    });
    expect(
      data<{ assignedToMe: number }>(
        await call('GET', '/admin/moderation/summary', moderator.token),
      ).assignedToMe,
    ).toBe(1);

    const escalated = data<CaseDetail>(
      await call('POST', `/admin/moderation/cases/${caseId}/escalate`, moderator.token, {
        reason: 'Needs a second opinion.',
      }),
    );
    expect(escalated).toMatchObject({ status: 'escalated', can: { decide: false } });
    const refused = await decide(moderator.token, caseId, { kind: 'warn' });
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('moderation.not_allowed');
    expect(
      (
        await call('POST', `/admin/moderation/cases/${caseId}/send-back`, moderator.token, {
          advice: 'Not mine to send.',
        })
      ).statusCode,
    ).toBe(403);

    const back = data<CaseDetail>(
      await call('POST', `/admin/moderation/cases/${caseId}/send-back`, boss.token, {
        advice: 'A warning is enough.',
      }),
    );
    expect(back).toMatchObject({
      status: 'underReview',
      escalation: {
        reason: 'Needs a second opinion.',
        sentBack: { advice: 'A warning is enough.' },
      },
    });
    expect(
      (
        await call('POST', `/admin/moderation/cases/${caseId}/send-back`, boss.token, {
          advice: 'Again please.',
        })
      ).statusCode,
    ).toBe(409);
    expect(
      await t.prisma.auditLog.count({ where: { action: { startsWith: 'admin.moderation.' } } }),
    ).toBe(3);
  });

  it('warns at once, tells the person without the note, and closes telling reporters', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await reportFromPartners(amara, chidi, 'harassment');
    const caseId = (await t.prisma.moderationCase.findFirstOrThrow()).id;
    const { token } = await admin(SUPER, 'Grace', 'Hopper');

    const badDays = await decide(token, caseId, { kind: 'warn', days: 3 });
    expect(badDays.statusCode).toBe(400);
    const noDays = await decide(token, caseId, { kind: 'restrict' });
    expect(noDays.statusCode).toBe(400);

    const warned = data<CaseDetail>(await decide(token, caseId, { kind: 'warn' }));
    expect(warned).toMatchObject({ status: 'decided', decision: { kind: 'warn', note: NOTE } });
    expect(errorOf(await decide(token, caseId, { kind: 'warn' })).code).toBe(
      'moderation.already_decided',
    );
    expect(subjects(chidi.email)).toContain('A warning about your StudiPod account');

    const standing = await web('GET', '/moderation/me', chidi.token);
    const notices = data<{
      notices: {
        id: string;
        kind: string;
        reasonCategory: string;
        canAppeal: boolean;
        seenAt: string | null;
      }[];
    }>(standing).notices;
    expect(notices).toMatchObject([
      { kind: 'warn', reasonCategory: 'harassment', canAppeal: true, seenAt: null },
    ]);
    expect(standing.body).not.toContain(NOTE);
    expect(standing.body).not.toContain('Grace');
    expect(
      (await web('POST', `/moderation/notices/${notices[0]!.id}/seen`, chidi.token)).statusCode,
    ).toBe(204);
    expect(
      (await web('POST', `/moderation/notices/${notices[0]!.id}/seen`, amara.token)).statusCode,
    ).toBe(404);

    const closed = data<CaseDetail>(
      await call('POST', `/admin/moderation/cases/${caseId}/close`, token),
    );
    expect(closed.status).toBe('closed');
    expect((await call('POST', `/admin/moderation/cases/${caseId}/close`, token)).statusCode).toBe(
      409,
    );
    expect(subjects(amara.email)).toContain('We reviewed your report');
    const reporter = data<{ reportUpdates: { id: string; outcome: string }[] }>(
      await web('GET', '/moderation/me', amara.token),
    );
    expect(reporter.reportUpdates).toEqual([
      expect.objectContaining({ id: caseId, outcome: 'actionTaken' }),
    ]);
  });

  it('dismisses and closes at once, telling reporters no rule was broken', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await reportFromPartners(amara, chidi, 'spam');
    const caseId = (await t.prisma.moderationCase.findFirstOrThrow()).id;
    const { token } = await admin(SUPER, 'Grace', 'Hopper');
    const dismissed = data<CaseDetail>(
      await decide(token, caseId, { kind: 'dismiss', reasonCategory: 'spam' }),
    );
    expect(dismissed).toMatchObject({ status: 'closed', decision: { kind: 'dismiss' } });
    expect(subjects(chidi.email)).toEqual([]);
    const reporter = data<{ reportUpdates: { outcome: string }[] }>(
      await web('GET', '/moderation/me', amara.token),
    );
    expect(reporter.reportUpdates).toMatchObject([{ outcome: 'noAction' }]);
    expect((await t.prisma.userReport.findFirstOrThrow()).status).toBe('DISMISSED');
    // A new report after the decision opens a new case.
    await reportFromPartners(amara, chidi, 'spam');
    expect(await t.prisma.moderationCase.count()).toBe(2);
  });

  it('restricts messaging with an emailed code', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const caseId = await messagesCase(amara, chidi);
    const { token } = await admin(SUPER, 'Grace', 'Hopper');

    const restricted = await decideWithCode(SUPER, token, caseId, { kind: 'restrict', days: 7 });
    expect(restricted).toMatchObject({
      status: 'decided',
      decision: { kind: 'restrict', days: 7 },
    });
    const standing = data<{ restriction: { until: string; reasonCategory: string } | null }>(
      await web('GET', '/moderation/me', chidi.token),
    );
    expect(standing.restriction?.reasonCategory).toBe('harassment');
    const conversation = await t.prisma.conversation.findFirstOrThrow();
    const refused = await web(
      'POST',
      `/messages/conversations/${conversation.id}/messages`,
      chidi.token,
      {
        text: 'Sorry',
      },
    );
    expect(errorOf(refused)).toMatchObject({
      code: 'messages.restricted',
      meta: { until: standing.restriction?.until },
    });
    expect(subjects(chidi.email)).toContain('You can’t send messages on StudiPod for now');
    expect((await call('GET', `/admin/users/${chidi.id}/moderation`, token)).json()).toMatchObject({
      data: {
        cases: [{ id: caseId }],
        decisions: [{ kind: 'restrict' }],
        restriction: { until: standing.restriction?.until },
        blocksAgainst: 0,
        reportsSent: 0,
      },
    });
  });

  it('suspends with a code, signs the person out, and takes an appeal by link that another admin answers', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await reportFromPartners(amara, chidi, 'harassment');
    const caseId = (await t.prisma.moderationCase.findFirstOrThrow()).id;
    const boss = await admin(SUPER, 'Grace', 'Hopper');
    const second = await admin(SECOND, 'Ada', 'Lovelace');

    const suspended = await decideWithCode(SUPER, boss.token, caseId, { kind: 'suspend' });
    expect(suspended.decision?.kind).toBe('suspend');
    expect(await t.prisma.user.findUniqueOrThrow({ where: { id: chidi.id } })).toMatchObject({
      status: 'SUSPENDED',
    });
    expect((await web('GET', '/moderation/me', chidi.token)).statusCode).toBe(401);
    expect(subjects(chidi.email)).toContain('Your StudiPod account is suspended');

    const token = appealToken(chidi.email);
    expect(
      (await web('GET', '/moderation/appeals/by-token?token=not-a-real-token-at-all-123'))
        .statusCode,
    ).toBe(400);
    const badLink = errorOf(
      await web('GET', '/moderation/appeals/by-token?token=not-a-real-token-at-all-123'),
    );
    expect(badLink.code).toBe('moderation.invalid_token');
    // People who can't log in are pointed to support by email.
    expect(badLink.meta?.supportEmail).toEqual(expect.stringContaining('@'));
    const about = data<{ kind: string; alreadyAppealed: boolean }>(
      await web('GET', `/moderation/appeals/by-token?token=${token}`),
    );
    expect(about).toMatchObject({
      kind: 'suspend',
      reasonCategory: 'harassment',
      alreadyAppealed: false,
      supportEmail: badLink.meta?.supportEmail,
    });
    const appealed = await web('POST', '/moderation/appeals/by-token', undefined, {
      token,
      message: 'The messages were a joke between friends. Please look again.',
    });
    expect(appealed.statusCode).toBe(201);
    const again = await web('POST', '/moderation/appeals/by-token', undefined, {
      token,
      message: 'Sending this a second time to be sure.',
    });
    expect(errorOf(again).code).toBe('moderation.already_appealed');

    const appeals = data<{
      items: { id: string; number: string; status: string; canAnswer: boolean }[];
    }>(await call('GET', '/admin/moderation/history/appeals?status=waiting', boss.token));
    expect(appeals.items).toMatchObject([
      { number: 'APL-101', status: 'waiting', canAnswer: false },
    ]);
    const self = await call(
      'POST',
      `/admin/moderation/history/appeals/${appeals.items[0]!.id}/answer`,
      boss.token,
      {
        outcome: 'change',
        note: 'I changed my mind.',
      },
    );
    expect(self.statusCode).toBe(403);
    expect(errorOf(self).code).toBe('moderation.not_allowed');

    const answered = await call(
      'POST',
      `/admin/moderation/history/appeals/${appeals.items[0]!.id}/answer`,
      second.token,
      {
        outcome: 'change',
        note: 'Context shows it was a joke.',
      },
    );
    expect(answered.statusCode).toBe(200);
    expect(data(answered)).toMatchObject({
      status: 'changed',
      answeredBy: { fullName: 'Ada Lovelace' },
    });
    expect(await t.prisma.user.findUniqueOrThrow({ where: { id: chidi.id } })).toMatchObject({
      status: 'ACTIVE',
      restrictedAt: null,
    });
    expect(subjects(chidi.email)).toContain('We answered your appeal');
    expect(data(await call('GET', '/admin/moderation/history/summary', boss.token))).toEqual({
      decisions: 1,
      last7Days: 1,
      changedOnAppealRate: 1,
      appealsWaiting: 0,
    });
    // After the change the link no longer works.
    expect((await web('GET', `/moderation/appeals/by-token?token=${token}`)).statusCode).toBe(400);
  });

  it('takes a suspended person out of their upcoming sessions without strikes', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const bola = await candidate('Bola', 'Ade');
    const dayo = await candidate('Dayo', 'Ige');
    await reportFromPartners(amara, chidi, 'harassment');
    const record = await t.prisma.moderationCase.findFirstOrThrow();
    const boss = await admin(SUPER, 'Grace', 'Hopper');
    const soon = (hours: number) => new Date(Date.now() + hours * 3_600_000);
    const seat = (userId: string, role: 'ORGANISER' | 'INVITEE', response = 'ACCEPTED') => ({
      userId,
      role,
      response: response as 'ACCEPTED' | 'PENDING',
    });
    const session = (
      organiserId: string,
      status: 'PROPOSED' | 'CONFIRMED' | 'COMPLETED',
      startsAt: Date,
      seats: ReturnType<typeof seat>[],
    ) =>
      t.prisma.studySession.create({
        data: {
          organiserId,
          title: 'Pharmacology practice',
          subject: 'Pharmacology',
          examId: 'gb-final-frca',
          status,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 3_600_000),
          minutes: 60,
          participants: { create: seats },
        },
      });
    // Chidi organises one, is the only invitee in another, and one of three in a group.
    const organised = await session(chidi.id, 'CONFIRMED', soon(1), [
      seat(chidi.id, 'ORGANISER'),
      seat(amara.id, 'INVITEE'),
    ]);
    const invited = await session(amara.id, 'PROPOSED', soon(30), [
      seat(amara.id, 'ORGANISER'),
      seat(chidi.id, 'INVITEE', 'PENDING'),
    ]);
    const group = await session(bola.id, 'CONFIRMED', soon(48), [
      seat(bola.id, 'ORGANISER'),
      seat(chidi.id, 'INVITEE'),
      seat(amara.id, 'INVITEE'),
      seat(dayo.id, 'INVITEE'),
    ]);
    const past = await session(chidi.id, 'COMPLETED', soon(-48), [
      seat(chidi.id, 'ORGANISER'),
      seat(amara.id, 'INVITEE'),
    ]);

    await decideWithCode(SUPER, boss.token, record.id, { kind: 'suspend' });

    const after = async (id: string) =>
      t.prisma.studySession.findUniqueOrThrow({
        where: { id },
        include: { participants: true, events: true },
      });
    const note = `Moderation decision on ${caseNumber(record.number)}`;
    for (const id of [organised.id, invited.id]) {
      const ended = await after(id);
      expect(ended).toMatchObject({
        status: 'CANCELLED',
        cancelReason: 'ADMIN',
        cancelIsLate: false,
        cancelledById: null,
        cancelledByAdminId: boss.id,
      });
      expect(ended.events).toMatchObject([{ kind: 'CANCELLED', actorAdminId: boss.id, note }]);
      expect(ended.participants.every((item) => item.lateCancellationAt === null)).toBe(true);
    }
    const carriesOn = await after(group.id);
    expect(carriesOn.status).toBe('CONFIRMED');
    expect(carriesOn.participants.find((item) => item.userId === chidi.id)?.leftAt).not.toBeNull();
    expect(
      carriesOn.participants.filter((item) => item.userId !== chidi.id && item.leftAt !== null),
    ).toHaveLength(0);
    expect(carriesOn.events).toMatchObject([{ kind: 'CANCELLED', actorAdminId: boss.id, note }]);
    expect((await after(past.id)).status).toBe('COMPLETED');

    // Amara sees both sessions cancelled by StudiPod, and the group still on.
    const mine = data<{
      upcoming: { id: string }[];
      history: {
        id: string;
        cancellation: { by: string; reason: string; isLate: boolean } | null;
      }[];
    }>(await web('GET', '/sessions', amara.token));
    expect(mine.upcoming.map((item) => item.id)).toEqual([group.id]);
    for (const id of [organised.id, invited.id]) {
      expect(mine.history.find((item) => item.id === id)?.cancellation).toMatchObject({
        by: 'studipod',
        reason: 'admin',
        isLate: false,
      });
    }
  });

  it('blocks with a code and keeps one appeal per decision within 14 days', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const bola = await candidate('Bola', 'Ade');
    await reportFromPartners(amara, chidi, 'fake');
    await reportFromPartners(amara, bola, 'offensive');
    const [first, second] = await t.prisma.moderationCase.findMany({ orderBy: { number: 'asc' } });
    const { token } = await admin(SUPER, 'Grace', 'Hopper');

    await decideWithCode(SUPER, token, first!.id, { kind: 'block', reasonCategory: 'fake' });
    expect(await t.prisma.user.findUniqueOrThrow({ where: { id: chidi.id } })).toMatchObject({
      status: 'BLOCKED',
      restrictionReason: 'fake-account',
    });
    expect(subjects(chidi.email)).toContain('Your StudiPod account is blocked');
    expect(appealToken(chidi.email)).toEqual(expect.any(String));

    const warned = data<CaseDetail>(
      await decide(token, second!.id, { kind: 'warn', reasonCategory: 'offensive' }),
    );
    const decisionId = warned.decision!.id;
    const short = await web('POST', '/moderation/appeals', bola.token, {
      decisionId,
      message: 'Too short',
    });
    expect(short.statusCode).toBe(400);
    const sent = await web('POST', '/moderation/appeals', bola.token, {
      decisionId,
      message: 'I did not mean to offend anyone. Please look again.',
    });
    expect(sent.statusCode).toBe(201);
    expect(data(sent)).toMatchObject({
      id: decisionId,
      canAppeal: false,
      appeal: { status: 'waiting' },
    });
    const twice = await web('POST', '/moderation/appeals', bola.token, {
      decisionId,
      message: 'Sending another appeal for the same thing.',
    });
    expect(errorOf(twice).code).toBe('moderation.already_appealed');
    expect(
      (
        await web('POST', '/moderation/appeals', amara.token, {
          decisionId,
          message: 'Not my decision at all.',
        })
      ).statusCode,
    ).toBe(404);

    await t.prisma.moderationAppeal.deleteMany();
    await t.prisma.moderationDecision.update({
      where: { id: decisionId },
      data: { appealBy: new Date(Date.now() - DAY) },
    });
    const late = await web('POST', '/moderation/appeals', bola.token, {
      decisionId,
      message: 'Is it too late to ask for another look?',
    });
    expect(errorOf(late).code).toBe('moderation.appeal_closed');
  });

  it('shows blocks and opens a report from one', async () => {
    const chidi = await candidate('Chidi', 'Obi');
    const blockers = await Promise.all(
      [
        ['Amara', 'Okafor'],
        ['Bola', 'Ade'],
        ['Efe', 'Ojo'],
      ].map(([f, l]) => candidate(f!, l!)),
    );
    for (const blocker of blockers) {
      expect(
        (
          await web('POST', '/partners/blocks', blocker.token, {
            userId: chidi.id,
            source: 'messages',
          })
        ).statusCode,
      ).toBe(204);
    }
    const { token } = await admin(SUPER, 'Grace', 'Hopper');
    expect(data(await call('GET', '/admin/moderation/blocks/summary', token))).toEqual({
      total: 3,
      last7Days: 3,
      blockedBy3OrMore: 1,
    });
    const several = data<{
      items: { person: { id: string }; blockedBy: number; openCaseId: string | null }[];
    }>(await call('GET', '/admin/moderation/blocks?tab=several', token));
    // The blocks already alerted Moderation: one case, raised for repeated blocks.
    const blocksCase = await t.prisma.moderationCase.findFirstOrThrow();
    expect(several.items).toMatchObject([
      { person: { id: chidi.id }, blockedBy: 3, openCaseId: blocksCase.id },
    ]);
    const all = data<{ total: number; items: { source: string }[] }>(
      await call('GET', '/admin/moderation/blocks?tab=all&q=Amara', token),
    );
    expect(all).toMatchObject({ total: 1, items: [{ source: 'messages' }] });

    const opened = await call('POST', '/admin/moderation/blocks/report', token, {
      userId: chidi.id,
      reasonCategory: 'harassment',
      details: 'Blocked by three people this week.',
    });
    expect(opened.statusCode).toBe(201);
    const row = data<CaseRow>(opened);
    expect(row).toMatchObject({
      id: blocksCase.id,
      number: 'RPT-2001',
      kind: 'user',
      reason: 'harassment',
      severity: 'high',
      reportsCount: 1,
      blocksCount: 3,
      repeatedBlocks: true,
    });
    const view = await detail(token, row.id);
    expect(view.reports).toMatchObject([
      { source: 'admin', details: 'Blocked by three people this week.' },
    ]);
    expect(view.reportersCount).toBe(0);
    expect(view.blockersCount).toBe(3);
    expect(view.timeline.at(-1)).toMatchObject({
      kind: 'reportAdded',
      actor: { type: 'admin', fullName: 'Grace Hopper' },
    });
    const after = data<{ items: { openCaseId: string | null }[] }>(
      await call('GET', '/admin/moderation/blocks?tab=several', token),
    );
    expect(after.items[0]?.openCaseId).toBe(row.id);
  });

  it('documents blocks on cases', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const schemas = document.components?.schemas as Record<
      string,
      { properties?: Record<string, { enum?: string[] }> }
    >;
    expect(schemas.CaseRowDoc?.properties).toMatchObject({
      reason: { enum: expect.arrayContaining(['blocked', 'harassment']) as unknown },
      blocksCount: expect.any(Object) as unknown,
      repeatedBlocks: expect.any(Object) as unknown,
    });
    expect(Object.keys(schemas.CaseDetailDoc?.properties ?? {})).toEqual(
      expect.arrayContaining(['blocks', 'blockersCount', 'repeatedBlocksAt']),
    );
    expect(schemas.BlockEntryDoc?.properties?.source?.enum).toEqual([
      'partners',
      'discover',
      'profile',
      'messages',
      'requests',
    ]);
    expect(schemas.BlockEntryDoc?.properties?.context?.enum).toEqual([
      'conversation',
      'messageRequest',
      'groupChat',
    ]);
  });

  it('documents every endpoint under its tag', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, [string, string[]]> = {
      '/api/v1/moderation/me': ['Moderation', ['get']],
      '/api/v1/moderation/notices/{id}/seen': ['Moderation', ['post']],
      '/api/v1/moderation/appeals': ['Moderation', ['post']],
      '/api/v1/moderation/appeals/by-token': ['Moderation', ['get', 'post']],
      '/api/v1/admin/moderation/summary': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/cases': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/assignees': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/cases/{id}': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/cases/{id}/assign': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/cases/{id}/escalate': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/cases/{id}/send-back': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/cases/{id}/decision': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/cases/{id}/close': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/cases/{id}/message-access': [
        'Admin moderation',
        ['post', 'delete'],
      ],
      '/api/v1/admin/moderation/cases/{id}/messages': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/challenges/{id}/confirm': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/challenges/{id}/resend': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/blocks/summary': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/blocks': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/blocks/report': ['Admin moderation', ['post']],
      '/api/v1/admin/moderation/history/summary': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/history/decisions': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/history/appeals': ['Admin moderation', ['get']],
      '/api/v1/admin/moderation/history/appeals/{id}/answer': ['Admin moderation', ['post']],
      '/api/v1/admin/users/{id}/moderation': ['Admin moderation', ['get']],
    };
    for (const [path, [tag, methods]] of Object.entries(expected)) {
      const item = document.paths[path] as Record<string, { tags?: string[] }> | undefined;
      expect(item).toBeDefined();
      for (const method of methods) expect(item?.[method]?.tags).toEqual([tag]);
    }
  });
});

describe('Blocks alert Moderation', () => {
  const block = (by: Person, about: Person, source = 'partners') =>
    web('POST', '/partners/blocks', by.token, { userId: about.id, source });

  it('files a block as a low "blocked" case, never naming who, and keeps it after unblocking', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    expect((await block(amara, chidi)).statusCode).toBe(204);
    // Blocking again changes nothing.
    expect((await block(amara, chidi)).statusCode).toBe(204);

    const { token } = await admin(SUPER, 'Grace', 'Hopper');
    const page = data<{ items: CaseRow[] }>(await call('GET', '/admin/moderation/cases', token));
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      kind: 'user',
      reason: 'blocked',
      severity: 'low',
      reportsCount: 0,
      blocksCount: 1,
      repeatedBlocks: false,
      subject: { id: chidi.id },
    });
    const caseId = page.items[0]!.id;
    const created = await t.prisma.moderationCase.findUniqueOrThrow({ where: { id: caseId } });
    expect(created.dueAt.getTime() - created.createdAt.getTime()).toBe(72 * 3_600_000);

    const view = await detail(token, caseId);
    expect(view.blockersCount).toBe(1);
    expect(view.blocks).toEqual([
      {
        id: expect.any(String) as unknown,
        source: 'partners',
        context: null,
        group: null,
        withReport: false,
        createdAt: expect.any(String) as unknown,
        unblockedAt: null,
      },
    ]);
    expect(view.timeline).toEqual([
      expect.objectContaining({
        kind: 'blockAdded',
        actor: { type: 'candidate', id: null, fullName: null },
      }),
    ]);
    expect(JSON.stringify(view)).not.toContain(amara.id);
    expect(JSON.stringify(view)).not.toContain('Amara');

    // Neither of them sees anything of it.
    for (const person of [amara, chidi]) {
      expect(data(await web('GET', '/moderation/me', person.token))).toMatchObject({
        notices: [],
        reportUpdates: [],
      });
    }

    expect((await web('DELETE', `/partners/blocks/${chidi.id}`, amara.token)).statusCode).toBe(204);
    const after = await detail(token, caseId);
    expect(after.blocksCount).toBe(1);
    expect(after.blocks[0]?.unblockedAt).toEqual(expect.any(String));
    expect(await t.prisma.userBlock.count()).toBe(0);
  });

  it('keeps Report + Also block to one alert, and notes where it happened', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const conversation = data<{ id: string }>(
      await web('POST', '/messages/conversations', amara.token, { partnerId: chidi.id }),
    ).id;
    const reported = await web('POST', '/messages/reports', amara.token, {
      conversationId: conversation,
      reason: 'harassment',
      details: 'He keeps insulting me.',
      alsoBlock: true,
    });
    expect(reported.statusCode).toBe(204);

    expect(await t.prisma.moderationCase.count()).toBe(1);
    const { token } = await admin(SUPER, 'Grace', 'Hopper');
    const caseId = (await t.prisma.moderationCase.findFirstOrThrow()).id;
    const view = await detail(token, caseId);
    expect(view).toMatchObject({
      reason: 'harassment',
      reportsCount: 1,
      blocksCount: 1,
      blocks: [{ source: 'messages', context: 'conversation', withReport: true }],
    });
    expect(view.timeline.map((entry) => entry.kind)).toEqual(['submitted']);
  });

  it('raises the case when 3 different people block within 30 days', async () => {
    const chidi = await candidate('Chidi', 'Obi');
    const people = await Promise.all(
      [
        ['Amara', 'Okafor'],
        ['Bola', 'Ade'],
        ['Efe', 'Ojo'],
      ].map(([f, l]) => candidate(f!, l!)),
    );
    await block(people[0]!, chidi);
    await block(people[1]!, chidi, 'discover');
    const before = await t.prisma.moderationCase.findFirstOrThrow();
    expect(before).toMatchObject({ severity: 'LOW', repeatedBlocksAt: null });

    await block(people[2]!, chidi, 'profile');

    const { token } = await admin(SUPER, 'Grace', 'Hopper');
    const view = await detail(token, before.id);
    expect(view).toMatchObject({
      reason: 'blocked',
      severity: 'high',
      blocksCount: 3,
      blockersCount: 3,
      repeatedBlocks: true,
      repeatedBlocksAt: expect.any(String) as unknown,
    });
    expect(view.timeline.map((entry) => entry.kind)).toEqual([
      'blockAdded',
      'blockAdded',
      'blockAdded',
      'repeatedBlocks',
    ]);
    expect(view.timeline.at(-1)?.actor.type).toBe('system');
    expect(new Date(view.dueAt).getTime() - Date.now()).toBeLessThanOrEqual(4 * 3_600_000);
  });
});
