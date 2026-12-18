import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { GroupDigestService } from '../../src/modules/notifications/group-digest.service';
import { NotificationDispatcher } from '../../src/modules/notifications/notification-dispatcher.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

// Settings › Notifications › Email digest for study group updates, against the database:
// emails are held instead of sent, one digest goes at 08:00 in the person's time zone and
// lists each update, and groups they left, blocks and the email switch are respected.

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
/** Monday 7 January 2030, 07:05 UTC: 08:05 in Lagos. Later than anything held in the tests. */
const MONDAY_LAGOS_8 = new Date('2030-01-07T07:05:00.000Z');
/** Tuesday 8 January 2030, 08:05 UTC. */
const TUESDAY_UTC_8 = new Date('2030-01-08T08:05:00.000Z');

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;
let digests: GroupDigestService;
let dispatcher: NotificationDispatcher;

interface Person {
  readonly id: string;
  readonly email: string;
  readonly token: string;
}

const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;

async function candidate(firstName: string, timezone: string | null): Promise<Person> {
  const email = `${firstName.toLowerCase()}@example.com`;
  const user = await t.prisma.user.create({
    data: {
      email,
      firstName,
      lastName: 'Okafor',
      emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
    },
  });
  if (timezone) {
    await t.prisma.candidateOnboarding.create({
      data: {
        userId: user.id,
        answers: { location: { timezone } } as never,
        completedSteps: ['welcome', 'location'],
        answeredSteps: ['welcome', 'location'],
      },
    });
  }
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, email, token };
}

async function patch(person: Person, body: object): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method: 'PATCH',
    url: `${API}/notifications/preferences`,
    headers: { origin: WEBAPP_ORIGIN, authorization: `Bearer ${person.token}` },
    payload: body,
  });
}

async function group(name: string, members: readonly Person[]): Promise<string> {
  const created = await t.prisma.studyGroup.create({
    data: { name, visibility: 'OPEN', members: { create: members.map((m) => ({ userId: m.id })) } },
  });
  return created.id;
}

/** The worker sending one study group email. */
function sendGroupEmail(person: Person, key: string, ref: Record<string, string>) {
  return dispatcher.deliver({ key, userId: person.id, ref, channel: 'email' }, true);
}

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
  digests = t.app.get(GroupDigestService, { strict: false });
  dispatcher = t.app.get(NotificationDispatcher, { strict: false });
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Study group email digest', () => {
  it('sends group emails at once by default', async () => {
    const chiamaka = await candidate('Chiamaka', 'Africa/Lagos');
    const groupId = await group('Final FRCA, Sep 2027', [chiamaka]);
    await expect(sendGroupEmail(chiamaka, 'group.made-owner', { groupId })).resolves.toMatchObject({
      status: 'delivered',
    });
    expect(t.email.to(chiamaka.email).at(-1)?.subject).toBe(
      'You’re now the admin of Final FRCA, Sep 2027',
    );
    expect(await t.prisma.groupDigestItem.count()).toBe(0);
  });

  it('holds group emails for a daily digest at 08:00 local time listing each update', async () => {
    const chiamaka = await candidate('Chiamaka', 'Africa/Lagos');
    expect(data<{ groupDigest: string }>(await patch(chiamaka, { groupDigest: 'daily' }))).toEqual(
      expect.objectContaining({ groupDigest: 'daily' }),
    );
    const owned = await group('Final FRCA, Sep 2027', [chiamaka]);
    const gone = await group('Pharmacology night owls', [chiamaka]);
    await sendGroupEmail(chiamaka, 'group.made-owner', { groupId: owned });
    await t.prisma.studyGroup.update({ where: { id: gone }, data: { deletedAt: new Date() } });
    await sendGroupEmail(chiamaka, 'group.deleted', { groupId: gone });

    // Nothing was emailed; both wait, and the delivery log says why.
    expect(t.email.to(chiamaka.email)).toHaveLength(0);
    expect(await t.prisma.groupDigestItem.count({ where: { userId: chiamaka.id } })).toBe(2);
    expect(
      await t.prisma.notificationDelivery.count({
        where: { userId: chiamaka.id, status: 'skipped', reason: 'in-digest' },
      }),
    ).toBe(2);

    // 07:05 in Lagos is too early; 08:05 queues it.
    await expect(digests.queueDue(new Date('2030-01-07T06:05:00.000Z'))).resolves.toBe(0);
    await expect(digests.queueDue(MONDAY_LAGOS_8)).resolves.toBe(1);

    await expect(digests.send(chiamaka.id, MONDAY_LAGOS_8, 'daily')).resolves.toEqual({
      status: 'sent',
      updates: 2,
    });
    const email = t.email.to(chiamaka.email).at(-1);
    expect(email?.subject).toBe('Your study group updates');
    expect(email?.text).toContain('Hi Chiamaka,');
    expect(email?.text).toContain('You have 2 updates from your study groups since yesterday.');
    expect(email?.text).toContain('Final FRCA, Sep 2027');
    expect(email?.text).toContain(`/groups/${owned}`);
    expect(email?.text).toContain('Pharmacology night owls was deleted and its chat is closed.');
    expect(email?.text).not.toContain('—');
    expect(email?.html).toContain('Open in StudiPod');
    expect(await t.prisma.groupDigestItem.count()).toBe(0);

    // A second run has nothing left to send.
    await expect(digests.send(chiamaka.id, MONDAY_LAGOS_8, 'daily')).resolves.toMatchObject({
      status: 'empty',
    });
    expect(t.email.to(chiamaka.email)).toHaveLength(1);
  });

  it('sends a weekly digest on Monday at 08:00, in UTC when the time zone is unknown', async () => {
    const amara = await candidate('Amara', null);
    await patch(amara, { groupDigest: 'weekly' });
    const groupId = await group('Final FRCA, Sep 2027', [amara]);
    await sendGroupEmail(amara, 'group.made-owner', { groupId });
    // Monday 07:05 UTC: not yet. Tuesday 08:05 UTC: not Monday.
    await expect(digests.queueDue(MONDAY_LAGOS_8)).resolves.toBe(0);
    await expect(digests.queueDue(TUESDAY_UTC_8)).resolves.toBe(0);
    await expect(digests.queueDue(new Date('2030-01-07T08:05:00.000Z'))).resolves.toBe(1);
    await digests.send(amara.id, new Date('2030-01-07T08:05:00.000Z'), 'weekly');
    expect(t.email.to(amara.email).at(-1)?.text).toContain(
      'You have 1 update from your study groups this week.',
    );
  });

  it('never lists groups the person left, or across a block', async () => {
    const chiamaka = await candidate('Chiamaka', 'Africa/Lagos');
    const kwame = await candidate('Kwame', 'Africa/Lagos');
    await patch(chiamaka, { groupDigest: 'daily' });
    const left = await group('Anatomy sprint', [chiamaka]);
    const stayed = await group('Final FRCA, Sep 2027', [chiamaka, kwame]);
    await sendGroupEmail(chiamaka, 'group.made-owner', { groupId: left });
    await sendGroupEmail(chiamaka, 'group.made-owner', { groupId: stayed, actorId: kwame.id });
    await t.prisma.groupMember.delete({
      where: { groupId_userId: { groupId: left, userId: chiamaka.id } },
    });
    await t.prisma.userBlock.create({
      data: { blockerId: chiamaka.id, blockedId: kwame.id, source: 'PROFILE' },
    });

    await expect(digests.send(chiamaka.id, MONDAY_LAGOS_8, 'daily')).resolves.toMatchObject({
      status: 'skipped',
    });
    expect(t.email.to(chiamaka.email)).toHaveLength(0);
    expect(await t.prisma.groupDigestItem.count()).toBe(0);
  });

  it('holds nothing while email is off for study groups, and discards what waited', async () => {
    const chiamaka = await candidate('Chiamaka', 'Africa/Lagos');
    await patch(chiamaka, { groupDigest: 'daily' });
    const groupId = await group('Final FRCA, Sep 2027', [chiamaka]);
    await sendGroupEmail(chiamaka, 'group.made-owner', { groupId });
    await patch(chiamaka, { groups: [{ group: 'groups', email: false }] });

    await expect(sendGroupEmail(chiamaka, 'group.made-owner', { groupId })).resolves.toMatchObject({
      status: 'skipped',
    });
    expect(await t.prisma.groupDigestItem.count()).toBe(1);
    await digests.send(chiamaka.id, MONDAY_LAGOS_8, 'daily');
    expect(t.email.to(chiamaka.email)).toHaveLength(0);
    expect(await t.prisma.groupDigestItem.count()).toBe(0);
  });

  it('sends what waited in the next run after going back to instant', async () => {
    const chiamaka = await candidate('Chiamaka', 'Africa/Lagos');
    await patch(chiamaka, { groupDigest: 'weekly' });
    const groupId = await group('Final FRCA, Sep 2027', [chiamaka]);
    await sendGroupEmail(chiamaka, 'group.made-owner', { groupId });
    await patch(chiamaka, { groupDigest: 'instant' });

    // Any hour: 15:05 in Lagos on a Thursday.
    const run = new Date('2030-01-10T14:05:00.000Z');
    await expect(digests.queueDue(run)).resolves.toBe(1);
    await expect(digests.send(chiamaka.id, run, 'instant')).resolves.toEqual({
      status: 'sent',
      updates: 1,
    });
    expect(t.email.to(chiamaka.email).at(-1)?.text).toContain(
      'You have 1 update from your study groups recently.',
    );
    // New group emails go at once again.
    await sendGroupEmail(chiamaka, 'group.made-owner', { groupId });
    expect(t.email.to(chiamaka.email).at(-1)?.subject).toBe(
      'You’re now the admin of Final FRCA, Sep 2027',
    );
  });
});
