import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { userReference } from '../../src/modules/admin/users/admin-users-present';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  TEST_MEDIA_URL,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const ADMIN = 'grace.hopper@studipod.com';
const VIEWER = 'katherine.johnson@studipod.com';
const ADMIN_PASSWORD = 'violet-harbour-lantern-92';
const CANDIDATE_PASSWORD = 'Harbour#Lantern92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };

let t: TestApp;

function call(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  token?: string,
  body?: Record<string, unknown>,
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
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; meta?: Record<string, unknown> } }>().error;

async function candidate(
  email: string,
  name = { firstName: 'Chiamaka', lastName: 'Eze' },
): Promise<{ id: string; token: string }> {
  const user = await t.prisma.user.create({
    data: {
      email,
      ...name,
      emailVerifiedAt: new Date(),
      passwordHash: await t.hasher.hash(CANDIDATE_PASSWORD),
    },
  });
  const issued = await t.app
    .get(CandidateSessionService)
    .start(user, CONTEXT, { persistent: true });
  return { id: user.id, token: issued.view.accessToken };
}

async function signIn(email: string): Promise<string> {
  const challenge = await call('POST', '/admin/auth/sign-in', undefined, {
    email,
    password: ADMIN_PASSWORD,
  });
  expect(challenge.statusCode).toBe(200);
  const verified = await call('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  expect(verified.statusCode).toBe(200);
  return data<{ accessToken: string }>(verified).accessToken;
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

/** Starts and confirms a change with the emailed code. */
async function act(
  token: string,
  userId: string,
  body: Record<string, unknown>,
): Promise<LightMyRequestResponse> {
  const started = await call('POST', `/admin/users/${userId}/actions`, token, body);
  expect(started.statusCode).toBe(201);
  const { challengeId } = data<{ challengeId: string }>(started);
  return call('POST', `/admin/users/actions/${challengeId}/confirm`, token, {
    code: actionCode(ADMIN),
  });
}

function logIn(email: string): Promise<LightMyRequestResponse> {
  return call(
    'POST',
    '/auth/log-in',
    undefined,
    { email, password: CANDIDATE_PASSWORD, remember: true },
    WEBAPP_ORIGIN,
  );
}

async function roleWith(key: string, permissions: string[]): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key },
    create: { key, name: key, description: 'Test role' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({ where: { key: { in: permissions } } });
  await t.prisma.rolePermission.createMany({
    data: found.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  });
  return key;
}

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  await seedAdministrator(t, {
    email: ADMIN,
    password: ADMIN_PASSWORD,
    firstName: 'Daniel',
    lastName: 'Ubani',
  });
});

describe('Account deactivation (webapp)', () => {
  it('asks, refuses a second request, then cancels', async () => {
    const { token } = await candidate('chiamaka@example.com');
    const none = await call(
      'GET',
      '/account/deactivation-request',
      token,
      undefined,
      WEBAPP_ORIGIN,
    );
    expect(data<{ status: string; needsPassword: boolean }>(none)).toEqual({
      status: 'none',
      needsPassword: true,
    });

    const wrong = await call(
      'POST',
      '/account/deactivation-request',
      token,
      { reason: 'passed-exam', password: 'Wrong#pass1' },
      WEBAPP_ORIGIN,
    );
    expect(wrong.statusCode).toBe(403);
    expect(errorOf(wrong).code).toBe('PASSWORD_INCORRECT');

    const asked = await call(
      'POST',
      '/account/deactivation-request',
      token,
      { reason: 'passed-exam', details: 'Thanks!', password: CANDIDATE_PASSWORD },
      WEBAPP_ORIGIN,
    );
    expect(asked.statusCode).toBe(201);
    expect(data<{ status: string; answerBy: string }>(asked)).toMatchObject({ status: 'pending' });

    const again = await call(
      'POST',
      '/account/deactivation-request',
      token,
      { reason: 'other', password: CANDIDATE_PASSWORD },
      WEBAPP_ORIGIN,
    );
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('DEACTIVATION_ALREADY_REQUESTED');

    const cancelled = await call(
      'DELETE',
      '/account/deactivation-request',
      token,
      undefined,
      WEBAPP_ORIGIN,
    );
    expect(cancelled.statusCode).toBe(204);
    const after = await call(
      'GET',
      '/account/deactivation-request',
      token,
      undefined,
      WEBAPP_ORIGIN,
    );
    expect(data<{ status: string }>(after).status).toBe('none');
  });
});

describe('Admin users', () => {
  it('needs users.view to read and users.manage to change', async () => {
    const { id } = await candidate('chiamaka@example.com');
    await seedAdministrator(t, {
      email: VIEWER,
      password: ADMIN_PASSWORD,
      roles: [await roleWith('users-viewer', ['users.view'])],
    });
    const viewer = await signIn(VIEWER);
    expect((await call('GET', '/admin/users', viewer)).statusCode).toBe(200);
    const blocked = await call('POST', `/admin/users/${id}/actions`, viewer, {
      action: 'reactivate',
      reason: 'Appeal accepted.',
    });
    expect(blocked.statusCode).toBe(403);
    expect((await call('GET', '/admin/users')).statusCode).toBe(401);
  });

  it('lists candidates with masked contact details, counts and search', async () => {
    const admin = await signIn(ADMIN);
    const chiamaka = await candidate('chiamaka.eze@gmail.com');
    await candidate('viktor@proton.me', { firstName: 'Viktor', lastName: 'Sand' });
    await t.prisma.user.create({
      data: { email: 'nia@example.com', firstName: 'Nia', lastName: 'Brown' },
    });

    const all = data<{
      items: Array<{ name: string; maskedEmail: string; status: string; plan: string }>;
      total: number;
      counts: { all: number };
      stats: { pendingVerification: number };
    }>(await call('GET', '/admin/users', admin));
    expect(all.total).toBe(3);
    expect(all.counts.all).toBe(3);
    expect(all.stats.pendingVerification).toBe(1);
    expect(all.items.map((item) => item.name)).toEqual([
      'Nia Brown',
      'Viktor Sand',
      'Chiamaka Eze',
    ]);
    expect(all.items[2]).toMatchObject({
      maskedEmail: 'c•••@g•••.com',
      status: 'active',
      plan: 'free',
    });
    expect(all.items[0]?.status).toBe('pending');
    expect(JSON.stringify(all)).not.toContain('chiamaka.eze@gmail.com');

    const search = async (q: string) =>
      data<{ total: number }>(
        await call('GET', `/admin/users?search=${encodeURIComponent(q)}`, admin),
      ).total;
    expect(await search('chiam')).toBe(1);
    expect(await search('Chiamaka Eze')).toBe(1);
    expect(await search(userReference(chiamaka.id).toUpperCase())).toBe(1);
    expect(await search('chiamaka.eze@gmail.com')).toBe(1);
    expect(await search('chiamaka.eze@gmail')).toBe(0);
    expect(data<{ total: number }>(await call('GET', '/admin/users?plan=plus', admin)).total).toBe(
      0,
    );
    expect((await call('GET', '/admin/users?plan=pro', admin)).statusCode).toBe(400);
    expect(
      data<{ total: number }>(await call('GET', '/admin/users?status=pending', admin)).total,
    ).toBe(1);
    expect((await call('GET', '/admin/users?page=0', admin)).statusCode).toBe(400);
  });

  it('shows a profile and 404s for unknown ids', async () => {
    const admin = await signIn(ADMIN);
    const { id } = await candidate('chiamaka.eze@gmail.com');
    const profile = data<{
      reference: string;
      status: string;
      contact: { maskedEmail: string; shown: unknown };
      account: { signIn: string[]; openSessions: number };
      activity: Array<{ kind: string }>;
    }>(await call('GET', `/admin/users/${id}`, admin));
    expect(profile).toMatchObject({
      reference: userReference(id),
      status: 'active',
      contact: { maskedEmail: 'c•••@g•••.com', shown: null },
      account: { signIn: ['password'], openSessions: 1 },
    });
    expect(profile.activity.map((event) => event.kind)).toContain('signed-in');
    expect((await call('GET', '/admin/users/not-a-uuid', admin)).statusCode).toBe(404);
    expect(
      (await call('GET', '/admin/users/0193a0b4-6f1e-7c3a-9d2e-5b8f2f81c0aa', admin)).statusCode,
    ).toBe(404);
  });

  it('shows the candidate’s current profile photo in the list and the profile', async () => {
    const admin = await signIn(ADMIN);
    const { id } = await candidate('chiamaka.eze@gmail.com');
    type Row = { id: string; initials: string; photoUrl: string | null };
    const rowPhoto = async () =>
      data<{ items: Row[] }>(await call('GET', '/admin/users', admin)).items.find(
        (item) => item.id === id,
      );
    const profilePhoto = async () =>
      data<{ initials: string; photoUrl: string | null }>(
        await call('GET', `/admin/users/${id}`, admin),
      );

    expect(await rowPhoto()).toMatchObject({ initials: 'CE', photoUrl: null });
    expect(await profilePhoto()).toMatchObject({ initials: 'CE', photoUrl: null });

    const first = `users/${id}/photo-first.webp`;
    await t.prisma.user.update({ where: { id }, data: { photoKey: first } });
    expect((await rowPhoto())?.photoUrl).toBe(`${TEST_MEDIA_URL}/${first}`);
    expect((await profilePhoto()).photoUrl).toBe(`${TEST_MEDIA_URL}/${first}`);

    // A new photo from the webapp shows on the next read, not a cached one.
    const second = `users/${id}/photo-second.webp`;
    await t.prisma.user.update({ where: { id }, data: { photoKey: second } });
    expect((await rowPhoto())?.photoUrl).toBe(`${TEST_MEDIA_URL}/${second}`);
    expect((await profilePhoto()).photoUrl).toBe(`${TEST_MEDIA_URL}/${second}`);

    await t.prisma.user.update({ where: { id }, data: { photoKey: null } });
    expect((await rowPhoto())?.photoUrl).toBeNull();
    expect((await profilePhoto()).photoUrl).toBeNull();
  });

  it('shows the candidate’s location, profession, About you and study preferences', async () => {
    const admin = await signIn(ADMIN);
    const { id } = await candidate('chiamaka.eze@gmail.com');
    await t.prisma.candidateOnboarding.create({
      data: {
        userId: id,
        completedSteps: [],
        answeredSteps: [],
        answers: {
          location: {
            countries: ['GB'],
            homeCountry: 'GB',
            regionId: 'london',
            timezone: 'Europe/London',
          },
          profession: {
            professionId: 'medical-doctor',
            educationLevelId: null,
            about: 'Happy to be the examiner.',
          },
          'study-style': { languages: ['en'], sessionMinutes: 75, partnerLevel: 'similar' },
        },
      },
    });
    const { about } = data<{ about: Record<string, unknown> }>(
      await call('GET', `/admin/users/${id}`, admin),
    );
    expect(about).toMatchObject({
      country: { code: 'GB' },
      region: 'London',
      timezone: 'Europe/London',
      profession: 'Medical doctor',
      educationLevel: null,
      aboutYou: 'Happy to be the examiner.',
      sessionMinutes: 75,
      partnerLevel: 'similar',
    });

    const { id: blank } = await candidate('viktor@proton.me', {
      firstName: 'Viktor',
      lastName: 'Sand',
    });
    const empty = data<{ about: Record<string, unknown> }>(
      await call('GET', `/admin/users/${blank}`, admin),
    ).about;
    expect(empty).toMatchObject({
      region: null,
      aboutYou: null,
      sessionMinutes: null,
      partnerLevel: null,
    });
  });

  it('blocks with an emailed code, then unblocks', async () => {
    const admin = await signIn(ADMIN);
    const { id, token } = await candidate('chiamaka.eze@gmail.com');

    const missing = await call('POST', `/admin/users/${id}/actions`, admin, {
      action: 'block',
      reason: 'Asked other candidates for money (RPT-2057).',
    });
    expect(missing.statusCode).toBe(400);

    const started = await call('POST', `/admin/users/${id}/actions`, admin, {
      action: 'block',
      category: 'scam-or-fraud',
      reason: 'Asked other candidates for money (RPT-2057).',
    });
    expect(started.statusCode).toBe(201);
    const challenge = data<{ challengeId: string; maskedEmail: string }>(started);
    expect(challenge.maskedEmail).toBe('g••••@studipod.com');
    expect(t.email.to(ADMIN).at(-1)?.text).toContain('to confirm blocking Chiamaka Eze');

    const code = actionCode(ADMIN);
    const wrongCode = code === '000000' ? '111111' : '000000';
    const wrong = await call(
      'POST',
      `/admin/users/actions/${challenge.challengeId}/confirm`,
      admin,
      {
        code: wrongCode,
      },
    );
    expect(wrong.statusCode).toBe(400);
    expect(errorOf(wrong)).toMatchObject({
      code: 'CODE_INCORRECT',
      meta: { attemptsRemaining: 4 },
    });

    const done = await call(
      'POST',
      `/admin/users/actions/${challenge.challengeId}/confirm`,
      admin,
      {
        code,
      },
    );
    expect(done.statusCode).toBe(200);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { id } });
    expect(user).toMatchObject({ status: 'BLOCKED', restrictionReason: 'scam-or-fraud' });
    expect(await t.prisma.userSession.count({ where: { userId: id, revokedAt: null } })).toBe(0);
    expect(
      (await call('GET', '/account/deactivation-request', token, undefined, WEBAPP_ORIGIN))
        .statusCode,
    ).toBe(401);
    const blockedLogIn = await logIn('chiamaka.eze@gmail.com');
    expect(blockedLogIn.statusCode).toBe(403);
    expect(errorOf(blockedLogIn).code).toBe('ACCOUNT_BLOCKED');
    expect(t.email.to('chiamaka.eze@gmail.com').length).toBe(1);

    const used = await call(
      'POST',
      `/admin/users/actions/${challenge.challengeId}/confirm`,
      admin,
      {
        code,
      },
    );
    expect(used.statusCode).toBe(410);

    const profile = data<{ status: string; restriction: Record<string, unknown> }>(
      await call('GET', `/admin/users/${id}`, admin),
    );
    expect(profile.status).toBe('blocked');
    expect(profile.restriction).toMatchObject({
      kind: 'blocked',
      reason: 'Scam or fraud',
      details: 'Asked other candidates for money (RPT-2057).',
      by: 'Daniel Ubani',
    });
    const blockedTab = data<{ total: number; counts: { blocked: number } }>(
      await call('GET', '/admin/users?tab=blocked', admin),
    );
    expect(blockedTab).toMatchObject({ total: 1, counts: { blocked: 1 } });

    const again = await call('POST', `/admin/users/${id}/actions`, admin, {
      action: 'block',
      category: 'spam',
      reason: 'Again',
    });
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('USER_ACTION_NOT_ALLOWED');

    const unblocked = await act(admin, id, {
      action: 'unblock',
      reason: 'Account was taken over. The owner has proved who they are.',
    });
    expect(unblocked.statusCode).toBe(200);
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id } })).status).toBe('ACTIVE');
    expect((await logIn('chiamaka.eze@gmail.com')).statusCode).toBe(200);
  });

  it('shows contact details for 10 minutes and hides them again', async () => {
    const admin = await signIn(ADMIN);
    const { id } = await candidate('chiamaka.eze@gmail.com');
    const shown = await act(admin, id, {
      action: 'show-contact',
      reason: 'Calling back about TCK-8851.',
    });
    expect(shown.statusCode).toBe(200);
    expect(data<{ contact: { email: string } }>(shown).contact.email).toBe(
      'chiamaka.eze@gmail.com',
    );
    const profile = data<{ contact: { shown: { email: string } | null } }>(
      await call('GET', `/admin/users/${id}`, admin),
    );
    expect(profile.contact.shown?.email).toBe('chiamaka.eze@gmail.com');
    expect((await call('DELETE', `/admin/users/${id}/contact`, admin)).statusCode).toBe(204);
    const hidden = data<{ contact: { shown: unknown } }>(
      await call('GET', `/admin/users/${id}`, admin),
    );
    expect(hidden.contact.shown).toBeNull();
    const audit = await t.prisma.auditLog.findFirst({
      where: { action: 'admin.users.contact_shown' },
    });
    expect(audit?.metadata).toMatchObject({ userId: id, reason: 'Calling back about TCK-8851.' });
  });

  it('locks the administrator after the last wrong code', async () => {
    const admin = await signIn(ADMIN);
    const { id } = await candidate('chiamaka.eze@gmail.com');
    const started = await call('POST', `/admin/users/${id}/actions`, admin, {
      action: 'show-contact',
      reason: 'Checking.',
    });
    const { challengeId } = data<{ challengeId: string }>(started);
    const code = actionCode(ADMIN);
    const wrongCode = code === '000000' ? '111111' : '000000';
    let last: LightMyRequestResponse | undefined;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      last = await call('POST', `/admin/users/actions/${challengeId}/confirm`, admin, {
        code: wrongCode,
      });
    }
    expect(last?.statusCode).toBe(423);
    expect(errorOf(last as LightMyRequestResponse).code).toBe('ACCOUNT_LOCKED');
    expect((await call('GET', '/admin/users', admin)).statusCode).toBe(401);
  });

  it('answers deactivation requests: open tickets first, then approve or decline', async () => {
    const admin = await signIn(ADMIN);
    const leaving = await candidate('sofia@example.com', { firstName: 'Sofia', lastName: 'Rossi' });
    const staying = await candidate('liam@example.com', { firstName: 'Liam', lastName: 'Murphy' });
    for (const person of [leaving, staying]) {
      const asked = await call(
        'POST',
        '/account/deactivation-request',
        person.token,
        { reason: 'passed-exam', password: CANDIDATE_PASSWORD },
        WEBAPP_ORIGIN,
      );
      expect(asked.statusCode).toBe(201);
    }
    const ticket = await t.prisma.supportTicket.create({
      data: {
        userId: leaving.id,
        topic: 'VIDEO',
        subject: 'Video won’t load',
        message: 'It spins.',
      },
    });
    await t.prisma.user.update({
      where: { id: leaving.id },
      data: { photoKey: `users/${leaving.id}/photo.webp` },
    });

    const queue = data<
      Array<{ name: string; daysLeft: number; openTickets: string[]; photoUrl: string | null }>
    >(await call('GET', '/admin/users/deactivation-requests', admin));
    expect(queue).toHaveLength(2);
    expect(queue.find((row) => row.name === 'Sofia Rossi')?.photoUrl).toBe(
      `${TEST_MEDIA_URL}/users/${leaving.id}/photo.webp`,
    );
    expect(queue.filter((row) => row.photoUrl === null)).toHaveLength(1);
    expect(queue.find((row) => row.name === 'Sofia Rossi')?.openTickets).toEqual([
      `TCK-${ticket.number}`,
    ]);
    expect(queue[0]?.daysLeft).toBe(30);
    expect(
      data<{ counts: { deactivation: number } }>(await call('GET', '/admin/users', admin)).counts
        .deactivation,
    ).toBe(2);

    const blocked = await call('POST', `/admin/users/${leaving.id}/actions`, admin, {
      action: 'approve-deactivation',
      reason: 'Asked to leave.',
    });
    expect(blocked.statusCode).toBe(409);
    expect(errorOf(blocked)).toMatchObject({
      code: 'DEACTIVATION_BLOCKED',
      meta: { openTickets: [`TCK-${ticket.number}`] },
    });

    await t.prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: 'RESOLVED' } });
    const approved = await act(admin, leaving.id, {
      action: 'approve-deactivation',
      reason: 'Asked to leave.',
    });
    expect(approved.statusCode).toBe(200);
    expect(data<{ eraseAt: string }>(approved).eraseAt).toBeDefined();
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: leaving.id } })).status).toBe(
      'DEACTIVATED',
    );
    expect(data<{ total: number }>(await call('GET', '/admin/users', admin)).total).toBe(1);

    // Logging in within 30 days reopens the account.
    const back = await logIn('sofia@example.com');
    expect(back.statusCode).toBe(200);
    expect(data<{ accountRestored?: boolean }>(back).accountRestored).toBe(true);
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: leaving.id } })).status).toBe(
      'ACTIVE',
    );

    const declined = await call(
      'POST',
      `/admin/users/${staying.id}/deactivation-request/decline`,
      admin,
      { message: 'Cancel your booked sessions first, then ask again.' },
    );
    expect(declined.statusCode).toBe(204);
    const answer = data<{ status: string; declineMessage: string }>(
      await call('GET', '/account/deactivation-request', staying.token, undefined, WEBAPP_ORIGIN),
    );
    expect(answer).toMatchObject({
      status: 'declined',
      declineMessage: 'Cancel your booked sessions first, then ask again.',
    });
    const twice = await call(
      'POST',
      `/admin/users/${staying.id}/deactivation-request/decline`,
      admin,
      { message: 'Again' },
    );
    expect(twice.statusCode).toBe(409);
  });
});
