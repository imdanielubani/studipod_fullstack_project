import { randomUUID } from 'node:crypto';
import type { LightMyRequestResponse } from 'fastify';
import { BODY_LIMIT_BYTES } from '../../src/bootstrap';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { IMPORT_LIMITS } from '../../src/modules/admin/catalogue/imports/catalogue-import-rules';
import {
  AUTH,
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  type TestApp,
} from './support/test-app';

const CATALOGUE = '/api/v1/admin/catalogue';
const ADMIN = 'grace.hopper@studipod.com';
const VIEWER = 'katherine.johnson@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const LOCATION = {
  countries: ['GB'],
  homeCountry: 'GB',
  regionId: 'london',
  timezone: 'Europe/London',
};

let t: TestApp;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function call(
  method: Method,
  path: string,
  token?: string,
  body?: unknown,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: path.startsWith('/api') ? path : `${CATALOGUE}${path}`,
    headers: {
      origin: DASHBOARD_ORIGIN,
      'user-agent': 'e2e',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(r: LightMyRequestResponse): T => r.json<{ data: T }>().data;
const errorOf = (r: LightMyRequestResponse) =>
  r.json<{
    error: {
      code: string;
      meta?: Record<string, unknown>;
      details?: { field: string; issue: string }[];
    };
  }>().error;

async function signIn(email: string): Promise<string> {
  const challenge = await call('POST', `${AUTH}/sign-in`, undefined, { email, password: PASSWORD });
  expect(challenge.statusCode).toBe(200);
  const verified = await call('POST', `${AUTH}/sign-in/verify`, undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  expect(verified.statusCode).toBe(200);
  return data<{ accessToken: string }>(verified).accessToken;
}

async function candidate(email: string): Promise<{ id: string; token: string }> {
  const user = await t.prisma.user.create({
    data: { email, firstName: 'Amara', lastName: 'Okafor', emailVerifiedAt: new Date() },
  });
  const issued = await t.app
    .get(CandidateSessionService)
    .start(user, CONTEXT, { persistent: true });
  return { id: user.id, token: issued.view.accessToken };
}

const webapp = (method: Method, path: string, token: string, body?: unknown) =>
  call(method, `/api/v1${path}`, token, body);

async function waitForEmail(address: string): Promise<{ subject: string; text: string }> {
  for (let i = 0; i < 50; i += 1) {
    const message = t.email.to(address)[0];
    if (message) return message;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`No email to ${address}`);
}

async function eventually<T>(read: () => Promise<T>, ok: (value: T) => boolean): Promise<T> {
  let value = await read();
  for (let i = 0; i < 100 && !ok(value); i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    value = await read();
  }
  return value;
}

let admin: string;

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
  admin = await signIn(ADMIN);
});

describe('access', () => {
  it('needs an admin session', async () => {
    expect((await call('GET', '/exams')).statusCode).toBe(401);
  });

  it('lets exams.view read but not change', async () => {
    const role = await t.prisma.role.upsert({
      where: { key: 'exam-viewer' },
      create: { key: 'exam-viewer', name: 'Exam viewer', description: 'Reads exams' },
      update: {},
    });
    const view = await t.prisma.permission.findUniqueOrThrow({ where: { key: 'exams.view' } });
    await t.prisma.rolePermission.createMany({
      data: [{ roleId: role.id, permissionId: view.id }],
      skipDuplicates: true,
    });
    await seedAdministrator(t, { email: VIEWER, password: PASSWORD, roles: ['exam-viewer'] });
    const token = await signIn(VIEWER);
    expect((await call('GET', '/exams', token)).statusCode).toBe(200);
    const denied = await call('POST', '/exams', token, { name: 'New exam', countryCode: 'GB' });
    expect(denied.statusCode).toBe(403);
    expect(errorOf(denied).meta).toMatchObject({ required: ['exams.manage'] });
  });
});

describe('exams', () => {
  it('adds, edits, hides and shows an exam, and the webapp follows', async () => {
    const created = await call('POST', '/exams', admin, {
      name: '  MRCEM   Primary ',
      countryCode: 'gb',
    });
    expect(created.statusCode).toBe(201);
    const exam = data<{ id: string; name: string; status: string; countryName: string }>(created);
    expect(exam).toMatchObject({
      id: 'gb-mrcem-primary',
      name: 'MRCEM Primary',
      status: 'live',
      countryName: 'United Kingdom',
    });

    const { token } = await candidate('amara@example.com');
    const listed = async () =>
      data<{ id: string }[]>(await webapp('GET', '/catalogue/exams?countries=GB', token)).map(
        (e) => e.id,
      );
    expect(await listed()).toContain('gb-mrcem-primary');

    const dup = await call('POST', '/exams', admin, { name: 'mrcem primary', countryCode: 'GB' });
    expect(dup.statusCode).toBe(409);
    expect(errorOf(dup).code).toBe('CATALOGUE_DUPLICATE');

    const edited = await call('PATCH', '/exams/gb-mrcem-primary', admin, {
      name: 'MRCEM Primary exam',
    });
    expect(data<{ name: string }>(edited).name).toBe('MRCEM Primary exam');

    expect(
      data<{ status: string }>(await call('POST', '/exams/gb-mrcem-primary/hide', admin)).status,
    ).toBe('hidden');
    expect(await listed()).not.toContain('gb-mrcem-primary');
    expect(
      data<{ status: string }>(await call('POST', '/exams/gb-mrcem-primary/show', admin)).status,
    ).toBe('live');
    expect(await listed()).toContain('gb-mrcem-primary');

    const audit = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'catalogue.exam.' } },
    });
    expect(audit.map((a) => a.action).sort()).toEqual([
      'catalogue.exam.added',
      'catalogue.exam.edited',
      'catalogue.exam.hidden',
      'catalogue.exam.shown',
    ]);
  });

  it('rejects an unknown country', async () => {
    const r = await call('POST', '/exams', admin, { name: 'Test', countryCode: 'ZZ' });
    expect(r.statusCode).toBe(422);
    expect(errorOf(r).code).toBe('CATALOGUE_INVALID');
  });

  it('keeps an exam candidates chose: delete is refused, hide keeps their answer valid', async () => {
    const { token } = await candidate('amara@example.com');
    await webapp('PUT', '/onboarding/steps/location', token, LOCATION);
    expect(
      (
        await webapp('PUT', '/onboarding/steps/exam', token, {
          exams: [{ examId: 'gb-final-frca', month: null }],
        })
      ).statusCode,
    ).toBe(200);

    const refused = await call('DELETE', '/exams/gb-final-frca', admin);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toMatchObject({ code: 'CATALOGUE_IN_USE', meta: { candidates: 1 } });

    await call('POST', '/exams/gb-final-frca/hide', admin);
    expect(
      (
        await webapp('PUT', '/onboarding/steps/exam', token, {
          exams: [{ examId: 'gb-final-frca', month: '2027-09' }],
        })
      ).statusCode,
    ).toBe(200);
    const other = await candidate('bola@example.com');
    await webapp('PUT', '/onboarding/steps/location', other.token, LOCATION);
    expect(
      (
        await webapp('PUT', '/onboarding/steps/exam', other.token, {
          exams: [{ examId: 'gb-final-frca', month: null }],
        })
      ).statusCode,
    ).toBe(422);

    await call('POST', '/exams', admin, { name: 'Unused exam', countryCode: 'GB' });
    expect((await call('DELETE', '/exams/gb-unused-exam', admin)).statusCode).toBe(204);
    expect((await call('DELETE', '/exams/gb-unused-exam', admin)).statusCode).toBe(404);
  });
});

describe('professions, groups and levels', () => {
  it('adds a profession to a group and refuses to delete a group that has professions', async () => {
    const p = await call('POST', '/professions', admin, {
      name: 'Sonographer',
      groupId: 'health',
      popular: true,
    });
    expect(data<{ id: string; groupName: string; popular: boolean }>(p)).toMatchObject({
      id: 'sonographer',
      groupName: 'Medical',
      popular: true,
    });
    expect(
      (await call('POST', '/professions', admin, { name: 'X', groupId: 'nope' })).statusCode,
    ).toBe(422);

    const g = data<{ id: string }>(
      await call('POST', '/profession-groups', admin, { name: 'Creative arts' }),
    );
    expect(g.id).toBe('creative-arts');
    expect(
      (await call('PATCH', '/profession-groups/creative-arts', admin, { name: 'Medical' }))
        .statusCode,
    ).toBe(409);
    const blocked = await call('DELETE', '/profession-groups/health', admin);
    expect(errorOf(blocked).code).toBe('CATALOGUE_IN_USE');
    expect((await call('DELETE', '/profession-groups/creative-arts', admin)).statusCode).toBe(204);
  });

  it('reorders education levels, and the webapp gets the new order', async () => {
    const levels = data<{ id: string; position: number }[]>(
      await call('GET', '/education-levels', admin),
    );
    const reversed = levels.map((l) => l.id).reverse();
    const r = await call('PUT', '/education-levels/order', admin, { ids: reversed });
    expect(data<{ id: string }[]>(r).map((l) => l.id)).toEqual(reversed);
    const { token } = await candidate('amara@example.com');
    expect(
      data<{ id: string }[]>(await webapp('GET', '/catalogue/education-levels', token)).map(
        (l) => l.id,
      ),
    ).toEqual(reversed);
    expect(
      (await call('PUT', '/education-levels/order', admin, { ids: reversed.slice(1) })).statusCode,
    ).toBe(422);
  });
});

describe('taxonomy', () => {
  it('hides a country, adds a region with time zones, and blocks deleting a region in use', async () => {
    const { token } = await candidate('amara@example.com');
    await call('POST', '/countries/fr/hide', admin);
    expect(
      data<{ code: string }[]>(await webapp('GET', '/catalogue/countries', token)).map(
        (c) => c.code,
      ),
    ).not.toContain('FR');
    await call('POST', '/countries/FR/show', admin);

    const bad = await call('POST', '/countries/KE/regions', admin, {
      name: 'Nairobi',
      timezones: [{ id: 'Mars/Olympus' }],
    });
    expect(errorOf(bad).details?.[0]).toMatchObject({
      field: 'timezones',
      issue: 'unknownTimeZone',
    });
    const region = data<{ id: string; slug: string }>(
      await call('POST', '/countries/KE/regions', admin, {
        name: 'Nairobi',
        timezones: [{ id: 'Africa/Nairobi' }],
      }),
    );
    expect(region.slug).toBe('nairobi');
    const regions = data<{ regions: { id: string }[] }>(
      await webapp('GET', '/catalogue/countries/KE/regions', token),
    );
    expect(regions.regions.map((r) => r.id)).toEqual(['nairobi']);

    await webapp('PUT', '/onboarding/steps/location', token, LOCATION);
    const london = (
      await t.prisma.catalogueRegion.findFirstOrThrow({
        where: { countryCode: 'GB', slug: 'london' },
      })
    ).id;
    expect(errorOf(await call('DELETE', `/regions/${london}`, admin)).code).toBe(
      'CATALOGUE_IN_USE',
    );
    expect((await call('DELETE', `/regions/${region.id}`, admin)).statusCode).toBe(204);
  });

  it('adds, renames and hides languages', async () => {
    const added = await call('POST', '/languages', admin, { code: 'TL', name: 'Tagalog' });
    expect(data<{ code: string }>(added).code).toBe('tl');
    expect(
      errorOf(await call('POST', '/languages', admin, { code: 'tl', name: 'Filipino' })).code,
    ).toBe('CATALOGUE_DUPLICATE');
    expect(
      data<{ name: string }>(await call('PATCH', '/languages/tl', admin, { name: 'Filipino' }))
        .name,
    ).toBe('Filipino');
    expect(data<{ status: string }>(await call('POST', '/languages/tl/hide', admin)).status).toBe(
      'hidden',
    );
  });
});

describe('requests', () => {
  it('groups asks, adds the exam to the askers and emails them', async () => {
    const a = await candidate('amara@example.com');
    const b = await candidate('bola@example.com');
    for (const who of [a, b]) {
      await webapp('PUT', '/onboarding/steps/location', who.token, LOCATION);
      await webapp('PUT', '/onboarding/steps/exam', who.token, {
        exams: [],
        requestedExams: ['MRCEM Primary'],
      });
      await webapp('POST', '/catalogue/exams/requests', who.token, {
        country: 'GB',
        name: 'mrcem primary',
      });
    }
    const waiting = data<{ id: string; askedCount: number }[]>(
      await call('GET', '/requests', admin),
    );
    expect(waiting).toHaveLength(1);
    expect(waiting[0]?.askedCount).toBe(2);
    expect(
      data<{ waiting: number; candidatesWaiting: number }>(
        await call('GET', '/requests/counts', admin),
      ),
    ).toMatchObject({ waiting: 1, candidatesWaiting: 2 });

    const id = waiting[0]?.id ?? '';
    const added = await call('POST', `/requests/${id}/add`, admin, { name: 'MRCEM Primary' });
    expect(data<{ status: string; resultId: string }>(added)).toMatchObject({
      status: 'added',
      resultId: 'gb-mrcem-primary',
    });
    const examOf = async (userId: string) =>
      (
        (await t.prisma.candidateOnboarding.findUniqueOrThrow({ where: { userId } })).answers as {
          exam?: unknown;
        }
      ).exam;
    const exam = await eventually(
      () => examOf(a.id),
      (value) => JSON.stringify(value).includes('gb-mrcem-primary'),
    );
    expect(exam).toEqual({ exams: [{ examId: 'gb-mrcem-primary', month: null }] });
    expect((await waitForEmail('bola@example.com')).subject).toBe(
      'MRCEM Primary is on your StudiPod profile',
    );
    // Besides the email, an in-app notice for each candidate who asked.
    const notices = await eventually(
      () => t.prisma.notification.findMany({ where: { type: 'exam.request-added' } }),
      (rows) => rows.length === 2,
    );
    expect(notices.map((row) => row.userId).sort()).toEqual([a.id, b.id].sort());
    expect(notices[0]?.data).toEqual({ requestId: id });

    expect(
      errorOf(await call('POST', `/requests/${id}/decline`, admin, { reason: 'duplicate' })).code,
    ).toBe('REQUEST_ALREADY_RESOLVED');
  });

  it('tells candidates in the app when their exam request is declined', async () => {
    const a = await candidate('amara@example.com');
    await webapp('PUT', '/onboarding/steps/location', a.token, LOCATION);
    await webapp('POST', '/catalogue/exams/requests', a.token, { country: 'GB', name: 'Exam X' });
    const [request] = data<{ id: string }[]>(await call('GET', '/requests', admin));
    const declined = await call('POST', `/requests/${request?.id}/decline`, admin, {
      reason: 'not-supported',
    });
    expect(declined.statusCode).toBe(200);
    const notices = await eventually(
      () => t.prisma.notification.findMany({ where: { userId: a.id } }),
      (rows) => rows.length === 1,
    );
    expect(notices[0]).toMatchObject({
      type: 'exam.request-declined',
      data: { requestId: request?.id },
    });
  });

  it('matches a profession request to an existing one', async () => {
    const a = await candidate('amara@example.com');
    await webapp('POST', '/catalogue/professions/requests', a.token, { name: 'Physician' });
    const [request] = data<{ id: string }[]>(await call('GET', '/requests', admin));
    expect(
      (await call('POST', `/requests/${request?.id}/match`, admin, { itemId: 'unknown' }))
        .statusCode,
    ).toBe(422);
    const matched = await call('POST', `/requests/${request?.id}/match`, admin, {
      itemId: 'medical-doctor',
      notify: false,
    });
    expect(data<{ status: string }>(matched).status).toBe('matched');
    const answers = (await t.prisma.candidateOnboarding.findUnique({ where: { userId: a.id } }))
      ?.answers;
    expect(answers ?? null).toBeNull();
    // A late ask for a resolved request gets the item at once, without reopening it.
    const late = await candidate('bola@example.com');
    await webapp('PUT', '/onboarding/steps/location', late.token, LOCATION);
    await webapp('POST', '/catalogue/professions/requests', late.token, { name: 'physician' });
    const lateAnswers = (
      await t.prisma.candidateOnboarding.findUniqueOrThrow({ where: { userId: late.id } })
    ).answers as { profession?: { professionId: string } };
    expect(lateAnswers.profession?.professionId).toBe('medical-doctor');
    expect(data<unknown[]>(await call('GET', '/requests', admin))).toHaveLength(0);
  });

  it('lets only one admin resolve a request', async () => {
    const a = await candidate('amara@example.com');
    await webapp('POST', '/catalogue/professions/requests', a.token, { name: 'Sonographer' });
    const [request] = data<{ id: string }[]>(await call('GET', '/requests', admin));
    const results = await Promise.all([
      call('POST', `/requests/${request?.id}/add`, admin, {
        name: 'Sonographer',
        groupId: 'health',
        notify: false,
      }),
      call('POST', `/requests/${request?.id}/decline`, admin, {
        reason: 'duplicate',
        notify: false,
      }),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await t.prisma.catalogueRequest.count({ where: { status: 'PENDING' } })).toBe(0);
  });

  it('puts the request back when the item cannot be added', async () => {
    const a = await candidate('amara@example.com');
    await webapp('POST', '/catalogue/professions/requests', a.token, { name: 'Doctor' });
    const [request] = data<{ id: string }[]>(await call('GET', '/requests', admin));
    const r = await call('POST', `/requests/${request?.id}/add`, admin, {
      name: 'Medical doctor',
      groupId: 'health',
    });
    expect(errorOf(r).code).toBe('CATALOGUE_DUPLICATE');
    const now = await t.prisma.catalogueRequest.findUniqueOrThrow({ where: { id: request?.id } });
    expect(now.status).toBe('PENDING');
  });

  it('limits how many requests one candidate can have waiting', async () => {
    const a = await candidate('amara@example.com');
    for (let i = 0; i < 20; i += 1) {
      await t.prisma.catalogueRequest.create({
        data: {
          type: 'PROFESSION',
          name: `Job ${i}`,
          groupKey: `PROFESSION||job ${i}`,
          askedCount: 1,
          firstAskedAt: new Date(),
          lastAskedAt: new Date(),
          askers: { create: { userId: a.id } },
        },
      });
    }
    const r = await webapp('POST', '/catalogue/professions/requests', a.token, {
      name: 'One more',
    });
    expect(r.statusCode).toBe(429);
    expect(errorOf(r)).toMatchObject({ code: 'CATALOGUE_REQUEST_LIMIT', meta: { limit: 20 } });
  });

  it('declines with a reason and reopens when someone asks again', async () => {
    const a = await candidate('amara@example.com');
    await webapp('POST', '/catalogue/professions/requests', a.token, { name: 'Astronaut' });
    const [request] = data<{ id: string }[]>(await call('GET', '/requests', admin));
    const declined = await call('POST', `/requests/${request?.id}/decline`, admin, {
      reason: 'not-supported',
      message: 'Not yet.',
    });
    expect(data<{ status: string; declineReason: string }>(declined)).toMatchObject({
      status: 'declined',
      declineReason: 'not-supported',
    });
    expect((await waitForEmail('amara@example.com')).text).toContain('Not yet.');
    // Professions get the email only; the in-app notice is for exam requests.
    expect(await t.prisma.notification.count({ where: { userId: a.id } })).toBe(0);
    expect(data<unknown[]>(await call('GET', '/requests?status=declined', admin))).toHaveLength(1);

    const b = await candidate('bola@example.com');
    await webapp('POST', '/catalogue/professions/requests', b.token, { name: 'astronaut' });
    const reopened = data<{ id: string; askedCount: number }[]>(
      await call('GET', '/requests', admin),
    );
    expect(reopened[0]).toMatchObject({ id: request?.id, askedCount: 2 });
  });
});

describe('imports', () => {
  const IMPORTS = '/imports';
  const rows = (...values: string[][]) => values.map((v, i) => ({ row: i + 2, values: v }));
  /** An exams row with only name, country and live: the directory columns left empty. */
  const exam = (name: string, code: string, live: string): string[] => [
    name,
    code,
    '',
    '',
    '',
    '',
    '',
    '',
    live,
  ];
  type Skipped = { row: number; note: string; values: string[] };
  type SkippedPage = { items: Skipped[]; total: number; page: number; pageSize: number };
  /** The import's skipped rows (first 100), read from the paged endpoint. */
  const skippedOf = async (r: LightMyRequestResponse): Promise<Skipped[]> => {
    const id = data<{ id: string }>(r).id;
    const page = await call('GET', `${IMPORTS}/${id}/skipped?pageSize=100`, admin);
    expect(page.statusCode).toBe(200);
    return data<SkippedPage>(page).items;
  };

  it('checks every row again, saves the changes together and keeps the skipped rows', async () => {
    const r = await call('POST', IMPORTS, admin, {
      list: 'exams',
      fileName: 'exams-nigeria-dec.csv',
      rows: rows(
        exam('MRCEM Primary', 'gb', 'yes'),
        exam('Final FRCA', 'GB', 'no'),
        exam('Primary FRCA', 'GB', 'yes'),
        exam('PLAB 3', 'ZZ', 'yes'),
        exam('', 'NG', 'yes'),
        exam('mrcem primary', 'GB', 'yes'),
        exam('USMLE Step 9', 'USA', 'yes'),
        exam('MDCN Part II', 'NG', 'maybe'),
      ),
    });
    expect(r.statusCode).toBe(201);
    const record = data<{
      id: string;
      added: number;
      updated: number;
      unchanged: number;
      skippedCount: number;
      by: { name: string };
    }>(r);
    expect(record).toMatchObject({
      added: 1,
      updated: 1,
      unchanged: 1,
      skippedCount: 5,
      by: { name: 'Ada Lovelace' },
    });
    expect(record).not.toHaveProperty('skipped');
    expect((await skippedOf(r)).map((s) => [s.row, s.note])).toEqual([
      [5, 'Unknown country code ZZ'],
      [6, 'Name is empty'],
      [7, 'Same as row 2'],
      [8, 'Use the 2-letter country code, like US'],
      [9, '“live” must be yes or no'],
    ]);
    expect(
      await t.prisma.catalogueExam.findUnique({ where: { id: 'gb-mrcem-primary' } }),
    ).toMatchObject({
      status: 'LIVE',
      countryCode: 'GB',
    });
    expect(
      (await t.prisma.catalogueExam.findUniqueOrThrow({ where: { id: 'gb-final-frca' } })).status,
    ).toBe('HIDDEN');

    const { token } = await candidate('amara@example.com');
    const listed = data<{ id: string }[]>(
      await webapp('GET', '/catalogue/exams?countries=GB', token),
    ).map((e) => e.id);
    expect(listed).toContain('gb-mrcem-primary');
    expect(listed).not.toContain('gb-final-frca');

    const history = data<{ id: string; skippedCount: number }[]>(await call('GET', IMPORTS, admin));
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ id: record.id, skippedCount: 5 });
    expect(history[0]).not.toHaveProperty('skipped');
    expect(await t.prisma.auditLog.count({ where: { action: 'catalogue.import.completed' } })).toBe(
      1,
    );
  });

  it('imports every exam column, keeps what empty cells leave out and skips bad values', async () => {
    const r = await call('POST', IMPORTS, admin, {
      list: 'exams',
      fileName: 'exams-directory.csv',
      rows: rows(
        [
          'MRCEM Primary',
          'GB',
          'medical',
          ' Royal College of Emergency Medicine ',
          'Basic sciences for emergency medicine.',
          'Line one.\nLine two.',
          'Anatomy; Physiology; anatomy',
          'Sep, March',
          '',
        ],
        ['Final FRCA', 'GB', '', '', 'The final anaesthesia exam.', '', '', 'All year', ''],
        ['Primary FRCA', 'GB', 'Cooking', '', '', '', '', '', ''],
        ['MDCN Part II', 'NG', '', '', '', '', '', 'Smarch', ''],
      ),
    });
    expect(r.statusCode).toBe(201);
    expect(data<{ added: number; updated: number; skippedCount: number }>(r)).toMatchObject({
      added: 1,
      updated: 1,
      skippedCount: 2,
    });
    expect(await skippedOf(r)).toMatchObject([
      { row: 4, note: 'Unknown category Cooking' },
      { row: 5, note: 'Unknown month smarch' },
    ]);
    expect(
      await t.prisma.catalogueExam.findUniqueOrThrow({ where: { id: 'gb-mrcem-primary' } }),
    ).toMatchObject({
      status: 'LIVE',
      groupId: 'health',
      organisation: 'Royal College of Emergency Medicine',
      summary: 'Basic sciences for emergency medicine.',
      about: 'Line one.\nLine two.',
      covers: ['Anatomy', 'Physiology'],
      usualMonths: [3, 9],
    });
    const before = await t.prisma.catalogueExam.findUniqueOrThrow({
      where: { id: 'gb-final-frca' },
    });
    expect(before).toMatchObject({
      status: 'LIVE',
      summary: 'The final anaesthesia exam.',
      usualMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    });

    // "none" clears the category, covers and months; empty cells keep the rest.
    const cleared = await call('POST', IMPORTS, admin, {
      list: 'exams',
      fileName: 'exams-clear.csv',
      rows: rows(['MRCEM Primary', 'GB', 'none', '', '', '', 'none', 'none', 'no']),
    });
    expect(data<{ updated: number }>(cleared).updated).toBe(1);
    expect(
      await t.prisma.catalogueExam.findUniqueOrThrow({ where: { id: 'gb-mrcem-primary' } }),
    ).toMatchObject({
      status: 'HIDDEN',
      groupId: null,
      organisation: 'Royal College of Emergency Medicine',
      summary: 'Basic sciences for emergency medicine.',
      covers: [],
      usualMonths: [],
    });
  });

  it('imports professions by group name and languages by code', async () => {
    const p = await call('POST', IMPORTS, admin, {
      list: 'professions',
      fileName: 'professions.csv',
      rows: rows(
        ['Sonographer', 'medical', 'yes', ''],
        ['Medical doctor', 'Medical', 'no', 'yes'],
        ['Chef', 'Kitchen', '', ''],
      ),
    });
    expect(data<{ added: number; updated: number; skippedCount: number }>(p)).toMatchObject({
      added: 1,
      updated: 1,
      skippedCount: 1,
    });
    expect(await skippedOf(p)).toMatchObject([{ note: 'Unknown group Kitchen' }]);
    expect(
      await t.prisma.catalogueProfession.findUnique({ where: { id: 'sonographer' } }),
    ).toMatchObject({
      groupId: 'health',
      popular: true,
      status: 'LIVE',
    });
    expect(
      (await t.prisma.catalogueProfession.findUniqueOrThrow({ where: { id: 'medical-doctor' } }))
        .popular,
    ).toBe(false);

    const l = await call('POST', IMPORTS, admin, {
      list: 'languages',
      fileName: 'languages.csv',
      rows: rows(['TL', 'Tagalog', 'yes'], ['en', 'English', 'no'], ['english', 'English', 'yes']),
    });
    expect(data<{ added: number; updated: number }>(l)).toMatchObject({
      added: 1,
      updated: 1,
    });
    expect(
      (await t.prisma.catalogueLanguage.findUniqueOrThrow({ where: { code: 'en' } })).status,
    ).toBe('HIDDEN');
  });

  describe('skipped rows', () => {
    /** An import with `count` skipped rows (unknown country codes), lines 2 onwards. */
    const importSkipping = async (count: number): Promise<string> => {
      const r = await call('POST', IMPORTS, admin, {
        list: 'exams',
        fileName: 'exams "bad".csv',
        rows: rows(...Array.from({ length: count }, (_, i) => exam(`Bad ${i}`, 'ZZ', 'yes'))),
      });
      expect(data<{ skippedCount: number }>(r).skippedCount).toBe(count);
      return data<{ id: string }>(r).id;
    };

    it('pages through them in file order and gives an empty page past the end', async () => {
      const id = await importSkipping(20);
      const page = (query: string) => call('GET', `${IMPORTS}/${id}/skipped${query}`, admin);
      const first = data<SkippedPage>(await page(''));
      expect(first).toMatchObject({ total: 20, page: 1, pageSize: 50 });
      expect(first.items).toHaveLength(20);
      const third = data<SkippedPage>(await page('?page=3&pageSize=8'));
      expect(third).toMatchObject({ total: 20, page: 3, pageSize: 8 });
      expect(third.items.map((s) => s.row)).toEqual([18, 19, 20, 21]);
      expect(third.items[0]).toEqual({
        row: 18,
        values: exam('Bad 16', 'ZZ', 'yes'),
        note: 'Unknown country code ZZ',
        display: expect.objectContaining({ item: 'Bad 16' }) as unknown,
      });
      expect(data<SkippedPage>(await page('?page=4&pageSize=8')).items).toEqual([]);
    });

    it('downloads them as CSV named after the file', async () => {
      const id = await importSkipping(3);
      const r = await call('GET', `${IMPORTS}/${id}/skipped/export`, admin);
      expect(r.statusCode).toBe(200);
      expect(r.headers['content-type']).toBe('text/csv; charset=utf-8');
      expect(r.headers['content-disposition']).toBe(
        `attachment; filename="exams _bad_-skipped.csv"; filename*=UTF-8''exams%20%22bad%22-skipped.csv`,
      );
      const lines = r.body.split('\r\n');
      expect(lines[0]).toBe(
        'row,name,country_code,category,exam_body,summary,about,covers,usual_months,live,why_skipped',
      );
      expect(lines.slice(1)).toEqual([
        '2,Bad 0,ZZ,,,,,,,yes,Unknown country code ZZ',
        '3,Bad 1,ZZ,,,,,,,yes,Unknown country code ZZ',
        '4,Bad 2,ZZ,,,,,,,yes,Unknown country code ZZ',
        '',
      ]);
    });

    it('is 404 for an unknown import or one older than the history, 400 for a bad id or page', async () => {
      const id = await importSkipping(1);
      const missing = await call('GET', `${IMPORTS}/${randomUUID()}/skipped`, admin);
      expect(missing.statusCode).toBe(404);
      expect(errorOf(missing).code).toBe('CATALOGUE_IMPORT_NOT_FOUND');
      await t.prisma.catalogueImport.update({
        where: { id },
        data: { createdAt: new Date(Date.now() - 400 * 86_400_000) },
      });
      for (const path of [`${id}/skipped`, `${id}/skipped/export`]) {
        const old = await call('GET', `${IMPORTS}/${path}`, admin);
        expect(old.statusCode).toBe(404);
        expect(errorOf(old).code).toBe('CATALOGUE_IMPORT_NOT_FOUND');
      }
      const badId = await call('GET', `${IMPORTS}/not-a-uuid/skipped`, admin);
      expect(badId.statusCode).toBe(400);
      expect(errorOf(badId)).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: [{ field: 'id', issue: 'isUuid' }],
      });
      for (const query of ['pageSize=101', 'pageSize=0', 'page=0', 'page=x']) {
        const bad = await call('GET', `${IMPORTS}/${id}/skipped?${query}`, admin);
        expect(bad.statusCode).toBe(400);
        expect(errorOf(bad).code).toBe('VALIDATION_FAILED');
      }
    });

    it('needs exams.view', async () => {
      const id = await importSkipping(1);
      expect((await call('GET', `${IMPORTS}/${id}/skipped`)).statusCode).toBe(401);
      await t.prisma.role.upsert({
        where: { key: 'no-exams' },
        create: { key: 'no-exams', name: 'No exams', description: 'Nothing about exams' },
        update: {},
      });
      await seedAdministrator(t, { email: VIEWER, password: PASSWORD, roles: ['no-exams'] });
      const outsider = await signIn(VIEWER);
      for (const path of [`${id}/skipped`, `${id}/skipped/export`]) {
        const denied = await call('GET', `${IMPORTS}/${path}`, outsider);
        expect(denied.statusCode).toBe(403);
        expect(errorOf(denied).meta).toMatchObject({ required: ['exams.view'] });
      }
    });
  });

  it('needs exams.import to import and rejects malformed bodies', async () => {
    const role = await t.prisma.role.upsert({
      where: { key: 'exam-viewer' },
      create: { key: 'exam-viewer', name: 'Exam viewer', description: 'Reads exams' },
      update: {},
    });
    const view = await t.prisma.permission.findUniqueOrThrow({ where: { key: 'exams.view' } });
    await t.prisma.rolePermission.createMany({
      data: [{ roleId: role.id, permissionId: view.id }],
      skipDuplicates: true,
    });
    await seedAdministrator(t, { email: VIEWER, password: PASSWORD, roles: ['exam-viewer'] });
    const viewer = await signIn(VIEWER);
    expect((await call('GET', IMPORTS, viewer)).statusCode).toBe(200);
    const denied = await call('POST', IMPORTS, viewer, {
      list: 'exams',
      fileName: 'a.csv',
      rows: rows(exam('A', 'GB', 'yes')),
    });
    expect(denied.statusCode).toBe(403);
    expect(errorOf(denied).meta).toMatchObject({ required: ['exams.import'] });

    expect(
      (
        await call('POST', IMPORTS, admin, {
          list: 'regions',
          fileName: 'a.csv',
          rows: rows(['A']),
        })
      ).statusCode,
    ).toBe(400);
    const tooMany = Array.from({ length: IMPORT_LIMITS.rows + 1 }, (_, i) => ({
      row: i + 2,
      values: exam(`X ${i}`, 'GB', 'yes'),
    }));
    const refused = await call('POST', IMPORTS, admin, {
      list: 'exams',
      fileName: 'a.csv',
      rows: tooMany,
    });
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused)).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'rows', issue: 'arrayMaxSize' }],
    });
    const extra = await call('POST', IMPORTS, admin, {
      list: 'exams',
      fileName: 'a.csv',
      rows: [{ row: 2, values: exam('X', 'GB', 'yes'), note: 'hi' }],
    });
    expect(errorOf(extra)).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'rows', issue: 'importRows' }],
    });
    expect(await t.prisma.catalogueImport.count()).toBe(0);
  });

  describe('a full file of 50,000 rows', () => {
    const ROWS = IMPORT_LIMITS.rows;
    const ABOUT = 'A long multiple choice exam on the sciences behind the specialty. '.repeat(5);
    /** About 500 characters a row, as a 25 MB file of 50,000 exams would have. */
    const fullRow = (i: number, summary: string): string[] => [
      `Fellowship exam ${i}`,
      i % 2 === 0 ? 'GB' : 'NG',
      'Medical',
      'Royal College of Examiners',
      summary,
      ABOUT,
      'Anatomy; Physiology; Pharmacology',
      'Mar; Sep',
      'yes',
    ];
    const fullFile = (summary: string, extra: number[] = []) =>
      [...Array.from({ length: ROWS }, (_, i) => i), ...extra].map((i, index) => ({
        row: index + 2,
        values: fullRow(i, summary),
      }));
    const timed = async (body: unknown) => {
      const started = performance.now();
      const response = await call('POST', IMPORTS, admin, body);
      return { response, seconds: (performance.now() - started) / 1000 };
    };

    it('adds them, then updates every one, each within seconds', async () => {
      const file = { list: 'exams', fileName: 'exams-full.csv', rows: fullFile('First summary.') };
      const bytes = Buffer.byteLength(JSON.stringify(file));
      expect(bytes).toBeGreaterThan(BODY_LIMIT_BYTES * 20);
      expect(bytes).toBeLessThan(IMPORT_LIMITS.bodyBytes);
      const before = await t.prisma.catalogueExam.aggregate({ _max: { sortOrder: true } });

      const added = await timed(file);
      expect(added.response.statusCode).toBe(201);
      expect(data<{ added: number; skippedCount: number }>(added.response)).toMatchObject({
        added: ROWS,
        skippedCount: 0,
      });
      expect(
        await t.prisma.catalogueExam.count({ where: { name: { startsWith: 'Fellowship' } } }),
      ).toBe(ROWS);
      const first = await t.prisma.catalogueExam.findUniqueOrThrow({
        where: { id: 'gb-fellowship-exam-0' },
      });
      const last = await t.prisma.catalogueExam.findUniqueOrThrow({
        where: { id: `ng-fellowship-exam-${ROWS - 1}` },
      });
      const start = before._max.sortOrder ?? 0;
      expect(first).toMatchObject({
        sortOrder: start + 1,
        groupId: 'health',
        summary: 'First summary.',
        covers: ['Anatomy', 'Physiology', 'Pharmacology'],
        usualMonths: [3, 9],
        status: 'LIVE',
      });
      expect(last.sortOrder).toBe(start + ROWS);

      // The same file with a new summary: every exam is updated, a repeat is skipped.
      const updated = await timed({
        list: 'exams',
        fileName: 'exams-full-2.csv',
        rows: fullFile('Second summary.')
          .slice(0, ROWS - 1)
          .concat({
            row: ROWS + 1,
            values: fullRow(0, 'Second summary.'),
          }),
      });
      expect(updated.response.statusCode).toBe(201);
      expect(data<{ updated: number; skippedCount: number }>(updated.response)).toMatchObject({
        updated: ROWS - 1,
        skippedCount: 1,
      });
      expect(await skippedOf(updated.response)).toMatchObject([{ note: 'Same as row 2' }]);
      expect(
        await t.prisma.catalogueExam.findUniqueOrThrow({ where: { id: 'gb-fellowship-exam-0' } }),
      ).toMatchObject({
        summary: 'Second summary.',
        about: first.about,
        groupId: 'health',
        sortOrder: start + 1,
        status: 'LIVE',
      });
      expect(await t.prisma.catalogueExam.count({ where: { summary: 'Second summary.' } })).toBe(
        ROWS - 1,
      );

      // Reported in the test output so the time can be followed between changes.
      process.stdout.write(
        `50,000-row import (${(bytes / 1024 / 1024).toFixed(1)} MB body): added in ${added.seconds.toFixed(1)} s, updated in ${updated.seconds.toFixed(1)} s\n`,
      );
      expect(added.seconds).toBeLessThan(60);
      expect(updated.seconds).toBeLessThan(60);
    }, 240_000);

    it('refuses a body over 32 MB on imports and over 1 MB everywhere else', async () => {
      const padding = 'x'.repeat(IMPORT_LIMITS.cell);
      const rowsOver = Math.ceil(IMPORT_LIMITS.bodyBytes / (IMPORT_LIMITS.cell * 9)) + 10;
      const huge = JSON.stringify({
        list: 'exams',
        fileName: 'huge.csv',
        rows: Array.from({ length: rowsOver }, (_, i) => ({
          row: i + 2,
          values: Array<string>(9).fill(padding),
        })),
      });
      expect(huge.length).toBeGreaterThan(IMPORT_LIMITS.bodyBytes);
      const tooLarge = await t.app.inject({
        method: 'POST',
        url: `${CATALOGUE}${IMPORTS}`,
        headers: {
          origin: DASHBOARD_ORIGIN,
          'user-agent': 'e2e',
          authorization: `Bearer ${admin}`,
          'content-type': 'application/json',
        },
        payload: huge,
      });
      expect(tooLarge.statusCode).toBe(413);
      expect(errorOf(tooLarge).code).toBe('PAYLOAD_TOO_LARGE');

      // Another admin route keeps the 1 MB limit: a 2 MB exam is refused before validation.
      const elsewhere = await call('POST', '/exams', admin, {
        name: 'x'.repeat(2 * BODY_LIMIT_BYTES),
        countryCode: 'GB',
      });
      expect(elsewhere.statusCode).toBe(413);
      expect(errorOf(elsewhere).code).toBe('PAYLOAD_TOO_LARGE');
      expect(await t.prisma.catalogueImport.count()).toBe(0);
    }, 60_000);
  });
});

describe('exam directory details', () => {
  interface AdminExam {
    id: string;
    groupId: string | null;
    groupName: string | null;
    organisation: string;
    summary: string;
    about: string;
    covers: string[];
    usualMonths: number[];
  }

  it('sets an exam’s category and directory text, audits it, and the directory shows it', async () => {
    const created = await call('POST', '/exams', admin, {
      name: 'MRCEM Primary',
      countryCode: 'GB',
      groupId: 'health',
      organisation: ' Royal College of Emergency Medicine ',
      summary: 'Basic sciences for emergency medicine.',
      covers: ['Anatomy', ' Physiology '],
      usualMonths: [9, 3],
    });
    expect(created.statusCode).toBe(201);
    expect(data<AdminExam>(created)).toMatchObject({
      groupId: 'health',
      groupName: 'Medical',
      organisation: 'Royal College of Emergency Medicine',
      covers: ['Anatomy', 'Physiology'],
      usualMonths: [3, 9],
      about: '',
    });

    const edited = await call('PATCH', '/exams/gb-mrcem-primary', admin, {
      groupId: null,
      about: 'A single-best-answer paper.',
      usualMonths: [],
    });
    expect(data<AdminExam>(edited)).toMatchObject({
      groupId: null,
      groupName: null,
      about: 'A single-best-answer paper.',
      usualMonths: [],
      summary: 'Basic sciences for emergency medicine.',
    });
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'catalogue.exam.edited' },
    });
    expect(JSON.stringify(audit.metadata)).toContain('A single-best-answer paper.');

    const { token } = await candidate('amara@example.com');
    const page = data<{ about: string; organisation: string; categoryId: string | null }>(
      await webapp('GET', '/exams/gb-mrcem-primary', token),
    );
    expect(page).toMatchObject({
      about: 'A single-best-answer paper.',
      organisation: 'Royal College of Emergency Medicine',
      categoryId: null,
    });
  });

  it('rejects an unknown category and out-of-range months', async () => {
    const unknown = await call('PATCH', '/exams/gb-final-frca', admin, { groupId: 'nope' });
    expect(unknown.statusCode).toBe(422);
    const months = await call('PATCH', '/exams/gb-final-frca', admin, { usualMonths: [0, 13] });
    expect(months.statusCode).toBe(400);
  });

  it('refuses to delete a category that exams use', async () => {
    const group = data<{ id: string }>(
      await call('POST', '/profession-groups', admin, { name: 'Aviation' }),
    );
    await call('PATCH', '/exams/gb-final-frca', admin, { groupId: group.id });
    const groups = data<{ id: string; exams: number }[]>(
      await call('GET', '/profession-groups', admin),
    );
    expect(groups.find((g) => g.id === group.id)?.exams).toBe(1);
    const refused = await call('DELETE', `/profession-groups/${group.id}`, admin);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused).meta).toMatchObject({ exams: 1 });
  });

  it('files an exam request under a category and adds the exam there', async () => {
    const a = await candidate('amara@example.com');
    await webapp('PUT', '/onboarding/steps/location', a.token, LOCATION);
    await webapp('PUT', '/onboarding/steps/profession', a.token, {
      professionId: 'medical-doctor',
      educationLevelId: null,
    });
    await webapp('POST', '/catalogue/exams/requests', a.token, { country: 'GB', name: 'Bar exam' });
    await webapp('POST', '/catalogue/exams/requests', a.token, {
      country: 'GB',
      name: 'Law finals',
      category: 'law',
    });
    const waiting = data<{ id: string; name: string; groupId: string | null; groupName: string }[]>(
      await call('GET', '/requests', admin),
    );
    expect(waiting.find((r) => r.name === 'Bar exam')).toMatchObject({ groupId: 'health' });
    const law = waiting.find((r) => r.name === 'Law finals');
    expect(law).toMatchObject({ groupId: 'law', groupName: 'Law' });

    const added = data<{ resultId: string }>(
      await call('POST', `/requests/${law?.id}/add`, admin, { name: 'Law finals' }),
    );
    const exam = data<AdminExam[]>(await call('GET', '/exams', admin)).find(
      (e) => e.id === added.resultId,
    );
    expect(exam?.groupId).toBe('law');
  });
});
