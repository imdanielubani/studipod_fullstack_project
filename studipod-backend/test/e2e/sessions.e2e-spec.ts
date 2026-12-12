import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { BookingSettingsService } from '../../src/modules/bookings/booking-settings.service';
import { MatchingSettingsService } from '../../src/modules/matching/matching-settings.service';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const ADMIN = 'grace.hopper@studipod.com';
const VIEWER = 'katherine.johnson@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const EXAM = 'gb-final-frca';
const DAYS = {
  days: [
    { date: '2027-09-14', slot: 'evening', start: '18:00', end: '21:00' },
    { date: '2027-09-16', slot: 'evening', start: '18:00', end: '21:00' },
  ],
};
const STARTS = '2027-09-14T17:00:00.000Z';
const PRIVATE_NOTE = 'My grandmother is in hospital, so sorry';
const MINUTE = 60_000;

jest.setTimeout(90_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: DASHBOARD_ORIGIN,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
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
  token: string;
}

interface SessionView {
  id: string;
  status: string;
  phase: string;
  startsAt: string;
  myRole: string;
  myResponse: string;
  participants: { id: string; fullName: string; response: string; noShowAt: string | null }[];
  pendingTime: { startsAt: string; proposedBy: string } | null;
  cancellation: { by: string; reason: string; isLate: boolean } | null;
  cancellationMessage: string | null;
  dispute: { status: string } | null;
  timeline: { kind: string; actor: string | null }[];
}

interface Lists {
  upcoming: SessionView[];
  incoming: SessionView[];
  sent: SessionView[];
  history: SessionView[];
  settings: Record<string, unknown>;
  weekly: { used: number; limit: number; resetsAt: string };
}

async function candidate(firstName: string, lastName: string): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
    },
  });
  const token = (await candidateSessions.start(user, CONTEXT, { persistent: true })).view
    .accessToken;
  const answers: Record<string, object> = {
    location: {
      countries: ['GB'],
      homeCountry: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    },
    exam: { exams: [{ examId: EXAM, month: '2027-09' }] },
    profession: { professionId: 'medical-doctor', educationLevelId: null },
    subjects: { subjects: ['Physiology', 'Pharmacology'], weakAreas: ['Pharmacology'] },
    'study-style': { languages: ['en'], sessionMinutes: 60, partnerLevel: 'any' },
    'exam-days': DAYS,
  };
  for (const [step, answer] of Object.entries(answers)) {
    expect((await call('PUT', `/onboarding/steps/${step}`, token, answer)).statusCode).toBe(200);
  }
  expect((await call('POST', '/onboarding/finish', token)).statusCode).toBe(200);
  return { id: user.id, token };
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

async function admin(email = ADMIN, roles?: string[]): Promise<string> {
  await seedAdministrator(t, {
    email,
    password: PASSWORD,
    firstName: 'Daniel',
    lastName: 'Ubani',
    ...(roles ? { roles } : {}),
  });
  return signIn(email);
}

/** An administrator who can see bookings and users but change nothing. */
async function viewer(): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key: 'bookings-viewer' },
    create: { key: 'bookings-viewer', name: 'Bookings viewer', description: 'Test' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({
    where: { key: { in: ['bookings.view', 'users.view'] } },
  });
  await t.prisma.rolePermission.createMany({
    data: found.map((p) => ({ roleId: role.id, permissionId: p.id })),
  });
  return admin(VIEWER, [role.key]);
}

function propose(organiser: Person, invitees: Person[], changes: Record<string, unknown> = {}) {
  return call('POST', '/sessions', organiser.token, {
    title: 'Pharmacology practice',
    examId: EXAM,
    subject: 'Pharmacology',
    kind: 'booked',
    visibility: 'private',
    startsAt: STARTS,
    minutes: 60,
    inviteeIds: invitees.map((p) => p.id),
    message: 'Shall we go through receptor theory?',
    ...changes,
  });
}

async function confirmed(organiser: Person, invitee: Person): Promise<string> {
  const created = await propose(organiser, [invitee]);
  expect(created.statusCode).toBe(201);
  const id = data<SessionView>(created).id;
  expect((await call('POST', `/sessions/${id}/accept`, invitee.token)).statusCode).toBe(200);
  return id;
}

/** Moves a session so it starts `offsetMs` from now. */
async function startIn(id: string, offsetMs: number, minutes = 60): Promise<void> {
  const startsAt = new Date(Date.now() + offsetMs);
  await t.prisma.studySession.update({
    where: { id },
    data: { startsAt, endsAt: new Date(startsAt.getTime() + minutes * MINUTE) },
  });
}

const lists = async (person: Person) => data<Lists>(await call('GET', '/sessions', person.token));
const ids = (items: SessionView[]) => items.map((item) => item.id);

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  t.app.get(BookingSettingsService).invalidate();
  t.app.get(MatchingSettingsService).invalidate();
});

describe('Sessions (candidates)', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/sessions')).statusCode).toBe(401);
    expect((await call('POST', '/sessions', undefined, {})).statusCode).toBe(401);
  });

  it('finds free times, proposes, suggests a new time, accepts and cancels', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);

    const free = data<{ slots: { startsAt: string; endsAt: string }[] }>(
      await call(
        'GET',
        `/sessions/free-times?with=${chidi.id}&minutes=60&from=2027-09-14T00:00:00.000Z&days=7`,
        amara.token,
      ),
    );
    expect(free.slots.map((slot) => slot.startsAt)).toEqual([
      '2027-09-14T17:00:00.000Z',
      '2027-09-14T18:00:00.000Z',
      '2027-09-14T19:00:00.000Z',
      '2027-09-16T17:00:00.000Z',
      '2027-09-16T18:00:00.000Z',
      '2027-09-16T19:00:00.000Z',
    ]);

    const created = await propose(amara, [chidi]);
    expect(created.statusCode).toBe(201);
    const proposed = data<SessionView>(created);
    expect(proposed).toMatchObject({ status: 'proposed', phase: 'upcoming', myRole: 'organiser' });
    expect(proposed.participants.map((p) => p.fullName)).toEqual(['Chidi Obi']);

    const amaraLists = await lists(amara);
    expect(ids(amaraLists.sent)).toEqual([proposed.id]);
    expect(amaraLists.weekly).toMatchObject({ used: 1, limit: 10 });
    expect(amaraLists.settings).not.toHaveProperty('reliability');
    expect(amaraLists.settings).not.toHaveProperty('weeklyBookingLimit');
    expect(ids((await lists(chidi)).incoming)).toEqual([proposed.id]);

    // Chidi suggests another time; now it waits for Amara.
    const moved = await call('POST', `/sessions/${proposed.id}/new-time`, chidi.token, {
      startsAt: '2027-09-16T18:00:00.000Z',
    });
    expect(moved.statusCode).toBe(200);
    expect(data<SessionView>(moved).pendingTime).toMatchObject({ proposedBy: 'you' });
    expect(ids((await lists(amara)).incoming)).toEqual([proposed.id]);
    expect(ids((await lists(chidi)).sent)).toEqual([proposed.id]);

    const accepted = data<SessionView>(
      await call('POST', `/sessions/${proposed.id}/accept`, amara.token),
    );
    expect(accepted).toMatchObject({
      status: 'confirmed',
      startsAt: '2027-09-16T18:00:00.000Z',
      pendingTime: null,
    });
    expect(accepted.timeline.map((step) => step.kind)).toEqual([
      'proposed',
      'newTimeProposed',
      'newTimeAccepted',
      'confirmed',
    ]);
    expect(ids((await lists(chidi)).upcoming)).toEqual([proposed.id]);

    // Busy now: the confirmed slot is no longer free.
    const after = data<{ slots: { startsAt: string }[] }>(
      await call(
        'GET',
        `/sessions/free-times?with=${chidi.id}&minutes=60&from=2027-09-16T00:00:00.000Z&days=1`,
        amara.token,
      ),
    );
    expect(after.slots.map((slot) => slot.startsAt)).not.toContain('2027-09-16T18:00:00.000Z');

    const cancelled = await call('POST', `/sessions/${proposed.id}/cancel`, chidi.token, {
      reason: 'unwell',
      message: PRIVATE_NOTE,
    });
    expect(cancelled.statusCode).toBe(200);
    const seen = data<SessionView>(await call('GET', `/sessions/${proposed.id}`, amara.token));
    expect(seen).toMatchObject({
      status: 'cancelled',
      cancellation: { by: 'partner', reason: 'unwell', isLate: false },
      cancellationMessage: PRIVATE_NOTE,
    });
    expect(ids((await lists(amara)).history)).toEqual([proposed.id]);

    // Administrators never receive the candidate's message.
    const token = await admin();
    const detail = await call('GET', `/admin/bookings/sessions/${proposed.id}`, token);
    expect(detail.statusCode).toBe(200);
    expect(detail.body).not.toContain(PRIVATE_NOTE);
    expect(
      data<{ cancellation: { reason: string; isLate: boolean } }>(detail).cancellation,
    ).toMatchObject({
      reason: 'unwell',
      isLate: false,
    });
    const listed = await call('GET', '/admin/bookings/sessions?tab=history', token);
    expect(listed.body).not.toContain(PRIVATE_NOTE);
    const userTab = await call('GET', `/admin/users/${chidi.id}/sessions`, token);
    expect(userTab.body).not.toContain(PRIVATE_NOTE);
  });

  it('declines, withdraws and hides sessions from outsiders', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const sarah = await candidate('Sarah', 'King');
    await partners(amara, chidi);

    const first = data<SessionView>(await propose(amara, [chidi]));
    const declined = await call('POST', `/sessions/${first.id}/decline`, chidi.token);
    expect(data<SessionView>(declined).status).toBe('declined');
    expect((await call('POST', `/sessions/${first.id}/accept`, chidi.token)).statusCode).toBe(409);

    const second = data<SessionView>(await propose(amara, [chidi]));
    expect((await call('DELETE', `/sessions/${second.id}/request`, chidi.token)).statusCode).toBe(
      403,
    );
    expect((await call('DELETE', `/sessions/${second.id}/request`, amara.token)).statusCode).toBe(
      204,
    );
    expect((await call('GET', `/sessions/${second.id}`, amara.token)).statusCode).toBe(404);

    const outsider = await call('GET', `/sessions/${first.id}`, sarah.token);
    expect(outsider.statusCode).toBe(404);
    expect(errorOf(outsider).code).toBe('sessions.not_found');

    const notPartner = await propose(amara, [sarah]);
    expect(notPartner.statusCode).toBe(403);
    expect(errorOf(notPartner).code).toBe('sessions.not_allowed');
  });

  it('starts Practise now when the partner accepts', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const created = await propose(amara, [chidi], { kind: 'instant', startsAt: undefined });
    expect(created.statusCode).toBe(201);
    const id = data<SessionView>(created).id;
    const accepted = data<SessionView>(await call('POST', `/sessions/${id}/accept`, chidi.token));
    expect(accepted).toMatchObject({ status: 'confirmed', phase: 'inProgress' });
    expect(
      (await call('POST', `/sessions/${id}/new-time`, chidi.token, { startsAt: STARTS }))
        .statusCode,
    ).toBe(409);
  });

  it('counts late cancellations and holds the weekly limit and restrictions', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const token = await admin();

    const id = await confirmed(amara, chidi);
    await startIn(id, 60 * MINUTE);
    const late = data<SessionView>(
      await call('POST', `/sessions/${id}/cancel`, amara.token, { reason: 'work' }),
    );
    expect(late.cancellation).toMatchObject({ by: 'you', isLate: true });

    const tab = data<{ totals: { lateCancellations: number; strikes: number } }>(
      await call('GET', `/admin/users/${amara.id}/sessions`, token),
    );
    expect(tab.totals).toMatchObject({ lateCancellations: 1, strikes: 1 });

    const cleared = await call(
      'POST',
      `/admin/bookings/sessions/${id}/participants/${amara.id}/clear-late-cancellation`,
      token,
      { note: 'Hospital shift, shown to us.' },
    );
    expect(cleared.statusCode).toBe(200);
    expect(
      data<{ timeline: { kind: string; note: string | null }[] }>(cleared).timeline.at(-1),
    ).toMatchObject({ kind: 'lateCancellationCleared', note: 'Hospital shift, shown to us.' });
    const again = await call(
      'POST',
      `/admin/bookings/sessions/${id}/participants/${amara.id}/clear-late-cancellation`,
      token,
      { note: 'Again' },
    );
    expect(again.statusCode).toBe(409);
    expect(
      data<{ totals: { strikes: number } }>(
        await call('GET', `/admin/users/${amara.id}/sessions`, token),
      ).totals.strikes,
    ).toBe(0);

    // Weekly limit: one proposal used, the limit lowered to 1.
    const current = data<{ settings: Record<string, unknown> }>(
      await call('GET', '/admin/bookings/settings', token),
    );
    const saved = await call('PUT', '/admin/bookings/settings', token, {
      settings: { ...current.settings, weeklyBookingLimit: 1 },
    });
    expect(saved.statusCode).toBe(200);
    const limited = await propose(amara, [chidi]);
    expect(limited.statusCode).toBe(429);
    expect(errorOf(limited)).toMatchObject({
      code: 'sessions.weekly_limit',
      meta: { used: 1, limit: 1 },
    });

    // Restriction blocks proposing until lifted.
    const restricted = await call('POST', '/admin/bookings/restrictions', token, {
      userId: chidi.id,
      days: 14,
      note: 'Three late cancellations.',
    });
    expect(restricted.statusCode).toBe(204);
    const blocked = await propose(chidi, [amara]);
    expect(blocked.statusCode).toBe(403);
    expect(errorOf(blocked).code).toBe('sessions.restricted');
    expect(errorOf(blocked).meta?.until).toEqual(expect.any(String));
    const reliability = data<{ items: { candidate: { id: string }; restriction: unknown }[] }>(
      await call('GET', '/admin/bookings/problems/reliability', token),
    );
    expect(reliability.items.map((item) => item.candidate.id)).toEqual([chidi.id]);
    expect(
      (await call('DELETE', `/admin/bookings/restrictions/${chidi.id}`, token)).statusCode,
    ).toBe(204);
    expect((await propose(chidi, [amara])).statusCode).toBe(201);

    const audits = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'admin.bookings.' } },
      select: { action: true },
    });
    expect(audits.map((a) => a.action).sort()).toEqual([
      'admin.bookings.late_cancellation_cleared',
      'admin.bookings.restriction_added',
      'admin.bookings.restriction_lifted',
      'admin.bookings.settings_updated',
    ]);
  });

  it('marks a no-show, disputes it once and lets an administrator reverse it', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const token = await admin();
    const id = await confirmed(amara, chidi);

    const early = await call('POST', `/sessions/${id}/no-show`, amara.token, { userId: chidi.id });
    expect(early.statusCode).toBe(409);
    expect(errorOf(early).code).toBe('sessions.too_early');

    await startIn(id, -15 * MINUTE);
    const marked = await call('POST', `/sessions/${id}/no-show`, amara.token, { userId: chidi.id });
    expect(marked.statusCode).toBe(200);
    expect(data<SessionView>(marked).status).toBe('noShow');
    const self = await call('POST', `/sessions/${id}/no-show`, chidi.token, { userId: chidi.id });
    expect(self.statusCode).toBe(403);

    expect((await call('POST', `/sessions/${id}/dispute`, amara.token, {})).statusCode).toBe(403);
    const disputed = await call('POST', `/sessions/${id}/dispute`, chidi.token, {
      message: 'I was there, my camera failed.',
    });
    expect(disputed.statusCode).toBe(200);
    expect(data<SessionView>(disputed).dispute).toEqual({ status: 'open' });
    const twice = await call('POST', `/sessions/${id}/dispute`, chidi.token, {});
    expect(twice.statusCode).toBe(409);
    expect(errorOf(twice).code).toBe('sessions.already_disputed');

    const open = data<{ items: { id: string; message: string }[]; openCount: number }>(
      await call('GET', '/admin/bookings/problems/disputes?status=open', token),
    );
    expect(open.openCount).toBe(1);
    expect(open.items[0]?.message).toBe('I was there, my camera failed.');

    const resolved = await call(
      'POST',
      `/admin/bookings/problems/disputes/${open.items[0]?.id}/resolve`,
      token,
      { outcome: 'reversed', note: 'The call log shows them joining.' },
    );
    expect(resolved.statusCode).toBe(200);
    expect(data<{ status: string }>(resolved).status).toBe('reversed');
    const after = data<SessionView>(await call('GET', `/sessions/${id}`, chidi.token));
    expect(after.status).toBe('confirmed');
    expect(after.dispute).toEqual({ status: 'reversed' });
    const fromAmara = data<SessionView>(await call('GET', `/sessions/${id}`, amara.token));
    expect(fromAmara.participants[0]).toMatchObject({ id: chidi.id, noShowAt: null });
    expect(
      (
        await call(
          'POST',
          `/admin/bookings/problems/disputes/${open.items[0]?.id}/resolve`,
          token,
          {
            outcome: 'upheld',
            note: 'Again',
          },
        )
      ).statusCode,
    ).toBe(409);
  });

  it('rejects bad input with field problems', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const badLength = await propose(amara, [chidi], { minutes: 7 });
    expect(badLength.statusCode).toBe(201); // 7 minutes is a custom length within 5 to 180
    const tooLong = await propose(amara, [chidi], { minutes: 200 });
    expect(tooLong.statusCode).toBe(400);
    expect(errorOf(tooLong).details).toEqual([{ field: 'minutes', issue: 'not_offered' }]);
    const notMine = await propose(amara, [chidi], { examId: 'gb-primary-frca' });
    expect(errorOf(notMine).details).toEqual([{ field: 'examId', issue: 'not_yours' }]);
    const badReason = await call(
      'POST',
      `/sessions/${data<SessionView>(badLength).id}/cancel`,
      amara.token,
      {
        reason: 'admin',
      },
    );
    expect(badReason.statusCode).toBe(400);
  });
});

describe('Bookings (administrators)', () => {
  it('lets viewers read and only managers change', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await confirmed(amara, chidi);
    const read = await viewer();
    const manager = await admin();

    for (const path of [
      '/admin/bookings/summary?period=7d',
      '/admin/bookings/sessions',
      `/admin/bookings/sessions/${id}`,
      '/admin/bookings/problems/disputes',
      '/admin/bookings/problems/reliability',
      '/admin/bookings/settings',
      `/admin/users/${amara.id}/sessions`,
    ]) {
      expect({ path, status: (await call('GET', path, read)).statusCode }).toEqual({
        path,
        status: 200,
      });
    }
    const forbidden = await call('POST', `/admin/bookings/sessions/${id}/cancel`, read, {
      note: 'No',
    });
    expect(forbidden.statusCode).toBe(403);
    expect(errorOf(forbidden).meta?.required).toEqual(['bookings.view', 'bookings.manage']);
    const settings = data<{ settings: Record<string, unknown> }>(
      await call('GET', '/admin/bookings/settings', read),
    );
    expect((await call('PUT', '/admin/bookings/settings', read, settings)).statusCode).toBe(403);
    expect(
      (
        await call('POST', '/admin/bookings/restrictions', read, {
          userId: amara.id,
          days: 3,
          note: 'x',
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (await call('DELETE', `/admin/bookings/restrictions/${amara.id}`, read)).statusCode,
    ).toBe(403);

    const page = data<{ items: { id: string; organiser: { email: string } }[]; total: number }>(
      await call('GET', '/admin/bookings/sessions?tab=upcoming&q=chidi', manager),
    );
    expect(page.total).toBe(1);
    expect(page.items[0]?.organiser.email).not.toBe('amara.okafor@example.com');
    expect(
      data<{ total: number }>(await call('GET', '/admin/bookings/sessions?tab=requests', manager))
        .total,
    ).toBe(0);

    const cancelled = await call('POST', `/admin/bookings/sessions/${id}/cancel`, manager, {
      note: 'Both asked us to cancel.',
    });
    expect(cancelled.statusCode).toBe(200);
    expect(
      data<{
        status: string;
        cancellation: { reason: string; isLate: boolean; byAdmin: { fullName: string } };
      }>(cancelled),
    ).toMatchObject({
      status: 'cancelled',
      cancellation: { reason: 'admin', isLate: false, byAdmin: { fullName: 'Daniel Ubani' } },
    });
    expect(
      (await call('POST', `/admin/bookings/sessions/${id}/cancel`, manager, { note: 'x' }))
        .statusCode,
    ).toBe(409);
    const seen = data<SessionView>(await call('GET', `/sessions/${id}`, amara.token));
    expect(seen.cancellation).toMatchObject({ by: 'studipod', reason: 'admin', isLate: false });

    const summary = data<{
      range: { bucket: string };
      totals: { cancelled: number; cancelRate: number };
      series: { cancelled: number }[];
    }>(await call('GET', '/admin/bookings/summary?period=today', manager));
    expect(summary.range.bucket).toBe('hour');
    expect(summary.totals).toMatchObject({ cancelled: 1, cancelRate: 1 });
    expect(summary.series.reduce((sum, point) => sum + point.cancelled, 0)).toBe(1);

    const audit = await t.prisma.auditLog.findFirst({
      where: { action: 'admin.bookings.session_cancelled' },
    });
    expect(audit).not.toBeNull();
  });

  it('validates booking settings with field problems', async () => {
    const token = await admin();
    const view = data<{
      settings: Record<string, unknown>;
      defaults: Record<string, unknown>;
      updatedBy: unknown;
    }>(await call('GET', '/admin/bookings/settings', token));
    expect(view.settings).toEqual(view.defaults);
    expect(view.updatedBy).toBeNull();
    const bad = await call('PUT', '/admin/bookings/settings', token, {
      settings: {
        ...view.settings,
        visibility: { private: false, group: true, open: true },
        sessionLengths: [60, 30],
      },
    });
    expect(bad.statusCode).toBe(400);
    expect(errorOf(bad).details).toEqual([
      { field: 'sessionLengths', issue: 'order' },
      { field: 'visibility.private', issue: 'required' },
    ]);
    const good = await call('PUT', '/admin/bookings/settings', token, {
      settings: { ...view.settings, requestExpiryDays: 3 },
    });
    expect(good.statusCode).toBe(200);
    expect(data<{ updatedBy: { name: string } }>(good).updatedBy?.name).toBe('Daniel Ubani');
  });

  it('returns not found for unknown ids', async () => {
    const token = await admin();
    const missing = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
    expect((await call('GET', `/admin/bookings/sessions/${missing}`, token)).statusCode).toBe(404);
    expect((await call('GET', '/admin/bookings/sessions/not-a-uuid', token)).statusCode).toBe(404);
    expect((await call('GET', `/admin/users/${missing}/sessions`, token)).statusCode).toBe(404);
    expect(
      (
        await call('POST', '/admin/bookings/restrictions', token, {
          userId: missing,
          days: 3,
          note: 'x',
        })
      ).statusCode,
    ).toBe(404);
  });
});
