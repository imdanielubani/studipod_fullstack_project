import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import type { Prisma } from '../../src/database/prisma/generated/client';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { MatchingPoolService } from '../../src/modules/matching/matching-pool.service';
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

// Each test signs up and onboards several candidates through the API.
jest.setTimeout(60_000);

let t: TestApp;
let sessions: CandidateSessionService;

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

/** A verified candidate who finished onboarding on the Final FRCA in London. */
async function candidate(
  firstName: string,
  lastName: string,
  steps: Record<string, object> = {},
): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
    },
  });
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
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
    ...steps,
  };
  // Onboarding picks one exam; the others are what My exams adds later (stored the same way,
  // here with their months, as for accounts saved when onboarding allowed two).
  const exams = (answers.exam as { exams: { examId: string; month: string | null }[] }).exams;
  for (const [step, answer] of Object.entries(answers)) {
    const body = step === 'exam' ? { ...answer, exams: exams.slice(0, 1) } : answer;
    const saved = await call('PUT', `/onboarding/steps/${step}`, token, body);
    expect(saved.statusCode).toBe(200);
  }
  expect((await call('POST', '/onboarding/finish', token)).statusCode).toBe(200);
  if (exams.length > 1) {
    await t.prisma
      .$executeRaw`UPDATE candidate_onboarding SET answers = jsonb_set(answers, '{exam,exams}', ${JSON.stringify(exams)}::jsonb) WHERE user_id = ${user.id}::uuid`;
  }
  return { id: user.id, token };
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

async function viewerRole(): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key: 'matching-viewer' },
    create: { key: 'matching-viewer', name: 'Matching viewer', description: 'Test' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({
    where: { key: { in: ['matching.view', 'users.view'] } },
  });
  await t.prisma.rolePermission.createMany({
    data: found.map((p) => ({ roleId: role.id, permissionId: p.id })),
  });
  return role.key;
}

async function settingsWith(token: string, changes: Record<string, unknown>) {
  const current = data<{ settings: Record<string, unknown> }>(
    await call('GET', '/admin/matching/settings', token),
  );
  return call('PUT', '/admin/matching/settings', token, { ...current.settings, ...changes });
}

/** Changes stored onboarding answers directly (for answers the API won't save). */
async function patchAnswers(
  userId: string,
  change: (answers: Record<string, unknown>) => Record<string, unknown>,
): Promise<void> {
  const row = await t.prisma.candidateOnboarding.findUniqueOrThrow({ where: { userId } });
  await t.prisma.candidateOnboarding.update({
    where: { userId },
    data: { answers: change(row.answers as Record<string, unknown>) as Prisma.InputJsonValue },
  });
}

/** A two-person study session between them. */
async function session(
  organiser: Person,
  invitee: Person,
  startsAt: Date,
  status: 'COMPLETED' | 'CONFIRMED' | 'CANCELLED',
): Promise<void> {
  await t.prisma.studySession.create({
    data: {
      organiserId: organiser.id,
      title: 'Pharmacology practice',
      subject: 'Pharmacology',
      examId: EXAM,
      status,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 3_600_000),
      minutes: 60,
      participants: {
        create: [
          { userId: organiser.id, role: 'ORGANISER', response: 'ACCEPTED' },
          { userId: invitee.id, role: 'INVITEE', response: 'ACCEPTED' },
        ],
      },
    },
  });
}

const names = (response: LightMyRequestResponse) =>
  data<{ items: { name: string }[] }>(response).items.map((item) => item.name);
const discover = (token: string, query = '') =>
  call('GET', `/partners/discover?examId=${EXAM}${query}`, token);

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  t.app.get(MatchingSettingsService).invalidate();
});

describe('Find partners', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/partners/overview')).statusCode).toBe(401);
    expect((await call('GET', `/partners/discover?examId=${EXAM}`)).statusCode).toBe(401);
  });

  it('discovers, requests, accepts, lists and removes a partner', async () => {
    const chidi = await candidate('Chidi', 'Obi');
    await candidate('Sarah', 'King', {
      location: {
        countries: ['GB'],
        homeCountry: 'GB',
        regionId: 'north-west',
        timezone: 'Europe/London',
      },
    });
    await candidate('Hidden', 'Person', {
      visibility: {
        visibility: 'invite-only',
        showProfession: true,
        showEducationLevel: true,
        showExamDate: true,
      },
    });
    await candidate('Other', 'Exam', {
      exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
    });
    const amara = await candidate('Amara', 'Okafor');

    const overview = data<{
      myExams: { id: string; name: string }[];
      allowance: { limit: number; used: number };
      rules: { noteMaxLength: number; requestExpiryDays: number };
      counts: { partners: number; received: number };
      options: { countries: { code: string }[]; educationLevels: unknown[] };
    }>(await call('GET', '/partners/overview', amara.token));
    expect(overview.myExams).toEqual([{ id: EXAM, name: 'Final FRCA' }]);
    expect(overview).toMatchObject({
      allowance: { limit: 5, used: 0 },
      rules: { noteMaxLength: 300, requestExpiryDays: 7 },
      counts: { partners: 0, received: 0 },
    });
    expect(overview.options.countries.map((c) => c.code)).toEqual(['GB']);
    // Partners are found by exam only: there is no education level filter to offer.
    expect(overview.options.educationLevels).toEqual([]);
    // Discover has no admin defaults any more: it opens with no filters.
    expect(overview.rules).not.toHaveProperty('discoverDefaults');

    const page = data<{
      total: number;
      items: { id: string; name: string; match: number; relation: string; reasons: unknown[] }[];
    }>(await discover(amara.token, '&sort=best&matchSchedule=true&timezone=near'));
    expect(page.total).toBe(2);
    expect(page.items.map((item) => item.name).sort()).toEqual(['Chidi Obi', 'Sarah King']);
    // Same exam and month, days, subjects and timezone; no weak area covered:
    // 25 + 25 + 20 + 0 + 10 = 80.
    expect(page.items[0]).toMatchObject({ relation: 'none', match: 80, rating: 'veryGood' });
    expect(page.items[0]?.reasons.length).toBeGreaterThan(0);
    // An education level filter from an older webapp is accepted and hides nobody.
    const withLevel = await discover(amara.token, '&education=doctorate');
    expect(withLevel.statusCode).toBe(200);
    expect(names(withLevel).sort()).toEqual(['Chidi Obi', 'Sarah King']);
    expect(names(await discover(amara.token, '&q=sarah'))).toEqual(['Sarah King']);
    const wrongExam = await call('GET', '/partners/discover?examId=gb-primary-frca', amara.token);
    expect(wrongExam.statusCode).toBe(400);

    type Profile = {
      factors: { key: string }[];
      exam: { name: string; date: string };
      canMessage: boolean;
    };
    const profile = data<Profile>(
      await call('GET', `/partners/candidates/${chidi.id}`, amara.token),
    );
    // Exam, availability, subjects, weak areas and time zone (profession never counts).
    expect(profile.factors.map((factor) => factor.key)).toEqual([
      'exam',
      'availability',
      'subjects',
      'weakAreas',
      'timezone',
    ]);
    expect(profile.exam).toEqual({ id: EXAM, name: 'Final FRCA', date: 'Sep 2027' });
    // Anyone may send Chidi a message request until Chidi allows partners only.
    expect(profile.canMessage).toBe(true);
    await t.prisma.user.update({ where: { id: chidi.id }, data: { whoCanMessage: 'PARTNERS' } });
    expect(
      data<Profile>(await call('GET', `/partners/candidates/${chidi.id}`, amara.token)).canMessage,
    ).toBe(false);
    await t.prisma.user.update({ where: { id: chidi.id }, data: { whoCanMessage: 'EVERYONE' } });
    const hidden = await t.prisma.user.findFirstOrThrow({ where: { firstName: 'Hidden' } });
    expect((await call('GET', `/partners/candidates/${hidden.id}`, amara.token)).statusCode).toBe(
      404,
    );

    const sent = await call('POST', '/partners/requests', amara.token, {
      recipientId: chidi.id,
      examId: EXAM,
      note: 'Hi Chidi, shall we practise on Tuesdays?',
    });
    expect(sent.statusCode).toBe(201);
    const again = await call('POST', '/partners/requests', amara.token, {
      recipientId: chidi.id,
      examId: EXAM,
    });
    expect(errorOf(again).code).toBe('ALREADY_REQUESTED');
    const back = await call('POST', '/partners/requests', chidi.token, {
      recipientId: amara.id,
      examId: EXAM,
    });
    expect(errorOf(back).code).toBe('ALREADY_REQUESTED');
    const requested = data<{ items: { id: string; relation: string }[] }>(
      await discover(amara.token),
    );
    expect(requested.items.find((item) => item.id === chidi.id)?.relation).toBe('requested');

    const inbox = data<{
      received: { id: string; note: string; candidate: { name: string } }[];
      sent: unknown[];
    }>(await call('GET', '/partners/requests', chidi.token));
    expect(inbox.received).toHaveLength(1);
    expect(inbox.received[0]).toMatchObject({
      note: 'Hi Chidi, shall we practise on Tuesdays?',
      candidate: { name: 'Amara Okafor' },
    });
    expect(
      data<{ sent: unknown[] }>(await call('GET', '/partners/requests', amara.token)).sent,
    ).toHaveLength(1);

    const requestId = inbox.received[0]?.id ?? '';
    const accepted = await call('POST', `/partners/requests/${requestId}/accept`, chidi.token);
    expect(accepted.statusCode).toBe(201);
    expect(data<{ name: string; examName: string }>(accepted)).toMatchObject({
      name: 'Amara Okafor',
      examName: 'Final FRCA',
    });
    expect(
      (await call('POST', `/partners/requests/${requestId}/accept`, chidi.token)).statusCode,
    ).toBe(409);

    expect(names(await call('GET', '/partners', amara.token))).toEqual(['Chidi Obi']);
    expect(names(await discover(amara.token))).toEqual(['Sarah King']);
    const connected = await call('POST', '/partners/requests', amara.token, {
      recipientId: chidi.id,
      examId: EXAM,
    });
    expect(errorOf(connected).code).toBe('ALREADY_CONNECTED');
    expect(
      data<{ relation: string }>(await call('GET', `/partners/candidates/${chidi.id}`, amara.token))
        .relation,
    ).toBe('connected');

    expect((await call('DELETE', `/partners/${chidi.id}`, amara.token)).statusCode).toBe(204);
    expect(names(await call('GET', '/partners', chidi.token))).toEqual([]);
    expect((await call('DELETE', `/partners/${chidi.id}`, amara.token)).statusCode).toBe(404);
  });

  it('filters by timezone, schedule and country with the viewer’s own answers', async () => {
    const sarah = await candidate('Sarah', 'King');
    const noZone = await candidate('Ngozi', 'Eze');
    await patchAnswers(noZone.id, (answers) => ({
      ...answers,
      location: { ...(answers.location as object), timezone: '' },
    }));
    const otherDays = await candidate('Tom', 'Walker', {
      'exam-days': {
        days: [{ date: '2027-09-20', slot: 'morning', start: '08:00', end: '12:00' }],
      },
    });
    await patchAnswers(otherDays.id, (answers) => ({ ...answers, 'exam-days': { days: [] } }));
    const lucas = await candidate('Lucas', 'Moreau', {
      'study-style': { languages: ['fr'], sessionMinutes: 60, partnerLevel: 'any' },
    });
    await patchAnswers(lucas.id, (answers) => ({
      ...answers,
      location: { ...(answers.location as object), homeCountry: 'FR', timezone: 'Europe/Paris' },
    }));
    await candidate('Other', 'Exam', {
      exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
      'study-style': { languages: ['es'], sessionMinutes: 60, partnerLevel: 'any' },
    });
    const amara = await candidate('Amara', 'Okafor');

    type Page = {
      total: number;
      items: { name: string; gmtOffset: number | null; localTime: string }[];
      facets: {
        languages: { code: string; count: number }[];
        countries: { code: string; label: string; count: number }[];
      };
    };
    const all = data<Page>(await discover(amara.token));
    expect(all.total).toBe(4);
    expect(all.items.find((item) => item.name === 'Ngozi Eze')).toMatchObject({
      gmtOffset: null,
      localTime: '',
    });
    expect(all.items.find((item) => item.name === 'Sarah King')?.gmtOffset).toBe(0);
    // Options come from this exam only: Spanish is only spoken on the other exam.
    expect(all.facets.languages).toEqual([
      { code: 'en', label: 'English', count: 3 },
      { code: 'fr', label: 'French', count: 1 },
    ]);
    expect(all.facets.countries).toEqual([
      { code: 'FR', label: 'France', count: 1 },
      { code: 'GB', label: 'United Kingdom', count: 3 },
    ]);

    // No timezone means left out of same and near; Paris is an hour away.
    expect(names(await discover(amara.token, '&timezone=same')).sort()).toEqual([
      'Sarah King',
      'Tom Walker',
    ]);
    expect(names(await discover(amara.token, '&timezone=near')).sort()).toEqual([
      'Lucas Moreau',
      'Sarah King',
      'Tom Walker',
    ]);
    // Match my schedule: a shared exam day slot; people who picked none are left out.
    expect(names(await discover(amara.token, '&matchSchedule=true')).sort()).toEqual([
      'Lucas Moreau',
      'Ngozi Eze',
      'Sarah King',
    ]);
    // Country wins over only my country; facets ignore the place filters.
    const clash = data<Page>(await discover(amara.token, '&country=FR&onlyMyCountry=true'));
    expect(clash.items.map((item) => item.name)).toEqual(['Lucas Moreau']);
    expect(clash.facets.countries).toHaveLength(2);
    expect(names(await discover(amara.token, '&onlyMyCountry=true'))).toHaveLength(3);
    expect(names(await discover(amara.token, '&language=fr'))).toEqual(['Lucas Moreau']);

    type Overview = { viewer: { hasTimezone: boolean; hasSchedule: boolean } };
    const overview = async (token: string) =>
      data<Overview>(await call('GET', '/partners/overview', token)).viewer;
    expect(await overview(amara.token)).toEqual({ hasTimezone: true, hasSchedule: true });
    // Without a timezone or exam days of their own, those filters are ignored.
    await patchAnswers(amara.id, (answers) => ({
      ...answers,
      location: { ...(answers.location as object), timezone: '' },
      'exam-days': { days: [] },
    }));
    expect(await overview(amara.token)).toEqual({ hasTimezone: false, hasSchedule: false });
    expect(data<Page>(await discover(amara.token, '&timezone=same&matchSchedule=true')).total).toBe(
      4,
    );
    // And others now leave them out of “Same timezone”.
    expect(names(await discover(sarah.token, '&timezone=same'))).toEqual(['Tom Walker']);
  });

  it('lists everyone on any of the viewer’s exams once, on their best exam, without an exam', async () => {
    const PRIMARY = 'gb-primary-frca';
    const twoExams = {
      exams: [
        { examId: EXAM, month: '2027-09' },
        { examId: PRIMARY, month: null },
      ],
    };
    await candidate('Chidi', 'Obi');
    const priya = await candidate('Priya', 'Sharma', {
      exam: { exams: [{ examId: PRIMARY, month: null }] },
    });
    // On both exams: the same month on the Final FRCA scores better there.
    await candidate('Grace', 'Adeyemi', { exam: twoExams });
    await candidate('Other', 'Exam', {
      exam: { exams: [{ examId: 'gb-fficm-final', month: null }] },
    });
    const amara = await candidate('Amara', 'Okafor', { exam: twoExams });

    type Card = { name: string; examId: string; examName: string; match: number };
    type Page = {
      total: number;
      items: Card[];
      facets: { languages: { code: string; count: number }[] };
    };
    const all = data<Page>(await call('GET', '/partners/discover', amara.token));
    expect(all.total).toBe(3);
    expect(all.items.map((item) => item.name).sort()).toEqual([
      'Chidi Obi',
      'Grace Adeyemi',
      'Priya Sharma',
    ]);
    const byName = new Map(all.items.map((item) => [item.name, item]));
    expect(byName.get('Grace Adeyemi')).toMatchObject({ examId: EXAM, examName: 'Final FRCA' });
    expect(byName.get('Priya Sharma')).toMatchObject({
      examId: PRIMARY,
      examName: 'Primary FRCA',
    });
    // The best exam's score: higher than Grace's score on the Primary FRCA alone.
    const onPrimary = data<Page>(
      await call('GET', `/partners/discover?examId=${PRIMARY}`, amara.token),
    );
    expect(onPrimary.items.map((item) => item.name).sort()).toEqual([
      'Grace Adeyemi',
      'Priya Sharma',
    ]);
    const graceOnPrimary = onPrimary.items.find((item) => item.name === 'Grace Adeyemi');
    expect(graceOnPrimary?.examId).toBe(PRIMARY);
    expect(byName.get('Grace Adeyemi')?.match).toBeGreaterThan(graceOnPrimary?.match ?? 100);
    // Facets, filters and the search work the same over all the exams.
    expect(all.facets.languages).toEqual([{ code: 'en', label: 'English', count: 3 }]);
    expect(names(await call('GET', '/partners/discover?q=priya', amara.token))).toEqual([
      'Priya Sharma',
    ]);
    expect(data<Page>(await call('GET', '/partners/discover?country=FR', amara.token)).total).toBe(
      0,
    );

    // The minimum score limits recommendations only. Discover lists everyone sharing an exam
    // whatever the score, and their profile opens: Priya (75) stays below a minimum of 80.
    // Priya shares Amara's second exam only (80): 25×80 + 25×100 + 20×50 + 20×50 + 10×100 = 7500.
    expect(byName.get('Priya Sharma')?.match).toBe(75);
    const token = await admin();
    const stricter = await settingsWith(token, {
      ratings: { excellent: 98, veryGood: 97, good: 96 },
      minimumScore: 80,
    });
    expect(stricter.statusCode).toBe(200);
    t.app.get(MatchingSettingsService).invalidate();
    expect(names(await call('GET', '/partners/discover', amara.token)).sort()).toEqual([
      'Chidi Obi',
      'Grace Adeyemi',
      'Priya Sharma',
    ]);
    expect((await call('GET', `/partners/candidates/${priya.id}`, amara.token)).statusCode).toBe(
      200,
    );
    // Home's Recommended partners put the 80s (at or above the minimum) first and fill the
    // page with the best of the rest, so Priya comes last rather than not at all.
    const recommended = names(
      await call('GET', '/partners/discover?recommended=true', amara.token),
    );
    expect(recommended.slice(0, 2).sort()).toEqual(['Chidi Obi', 'Grace Adeyemi']);
    expect(recommended[2]).toBe('Priya Sharma');
    expect(
      names(
        await call('GET', '/partners/discover?recommended=true&sort=newest&limit=2', amara.token),
      ).sort(),
    ).toEqual(['Chidi Obi', 'Grace Adeyemi']);

    // Someone without exams sees nobody, with or without an exam.
    const noExams = await candidate('Ngozi', 'Eze');
    await patchAnswers(noExams.id, (answers) => ({ ...answers, exam: { exams: [] } }));
    expect(data<Page>(await call('GET', '/partners/discover', noExams.token)).total).toBe(0);
    expect((await call('GET', `/partners/discover?examId=${EXAM}`, noExams.token)).statusCode).toBe(
      400,
    );
  });

  it('lists anyone sharing one, two or three exams, more shared and the primary exam first', async () => {
    const PRIMARY = 'gb-primary-frca';
    const FFICM = 'gb-fficm-final';
    const month = (examId: string) => ({ examId, month: null });
    // Amara: Final FRCA from onboarding (primary), Primary FRCA and FFICM from My exams.
    const amara = await candidate('Amara', 'Okafor', {
      exam: { exams: [month(EXAM), month(PRIMARY), month(FFICM)] },
    });
    // Each answers the same otherwise; the exams alone decide the order.
    await candidate('Chidi', 'Obi', { exam: { exams: [month(EXAM)] } });
    await candidate('Priya', 'Sharma', { exam: { exams: [month(FFICM)] } });
    await candidate('Grace', 'Adeyemi', { exam: { exams: [month(FFICM), month(PRIMARY)] } });
    await candidate('Femi', 'Bello', {
      exam: { exams: [month(PRIMARY), month(FFICM), month(EXAM), month('gb-mrcp-uk-part-1')] },
    });
    await candidate('Ngozi', 'Eze', { exam: { exams: [month('gb-mrcp-uk-part-1')] } });

    type Card = {
      name: string;
      examId: string;
      sharedExams: { id: string; name: string; primary: boolean }[];
      sharedCount: number;
      reasons: { text: string }[];
    };
    const page = data<{ total: number; items: Card[] }>(
      await call('GET', '/partners/discover', amara.token),
    );
    // Three shared, then two, then the primary exam, then another exam; Ngozi shares none.
    expect(page.items.map((card) => [card.name, card.sharedCount])).toEqual([
      ['Femi Bello', 3],
      ['Grace Adeyemi', 2],
      ['Chidi Obi', 1],
      ['Priya Sharma', 1],
    ]);
    const byName = new Map(page.items.map((card) => [card.name, card]));
    expect(byName.get('Femi Bello')).toMatchObject({
      examId: EXAM,
      sharedExams: [
        { id: EXAM, name: 'Final FRCA', primary: true },
        { id: PRIMARY, name: 'Primary FRCA', primary: false },
        { id: FFICM, name: 'FFICM Final', primary: false },
      ],
    });
    expect(byName.get('Femi Bello')?.reasons[0]?.text).toBe(
      'Also preparing for Final FRCA, Primary FRCA and 1 more',
    );
    expect(byName.get('Grace Adeyemi')?.reasons[0]?.text).toBe(
      'Also preparing for Primary FRCA and FFICM Final',
    );
    // Filtering by one exam lists everyone with it, still naming every shared exam.
    const onFficm = data<{ items: Card[] }>(
      await call('GET', `/partners/discover?examId=${FFICM}`, amara.token),
    );
    expect(onFficm.items.map((card) => card.name)).toEqual([
      'Femi Bello',
      'Grace Adeyemi',
      'Priya Sharma',
    ]);
    expect(onFficm.items[0]).toMatchObject({ examId: FFICM, sharedCount: 3 });
    // Home's recommendations rank the same way.
    expect(names(await call('GET', '/partners/discover?recommended=true', amara.token))).toEqual([
      'Femi Bello',
      'Grace Adeyemi',
      'Chidi Obi',
      'Priya Sharma',
    ]);
    // The profile carries the same list.
    const femi = await t.prisma.user.findFirstOrThrow({ where: { firstName: 'Femi' } });
    const profile = data<Card>(await call('GET', `/partners/candidates/${femi.id}`, amara.token));
    expect(profile.sharedCount).toBe(3);

    // The pool's limit cuts the weakest exam matches, never the primary exam for a newer one.
    const pool = t.app.get(MatchingPoolService);
    const two = await pool.eligible(amara.id, [EXAM, PRIMARY, FFICM], { limit: 3 });
    expect(two.map((member) => member.user.firstName).sort()).toEqual(['Chidi', 'Femi', 'Grace']);
  });

  it('lists people on a related exam (same category) after the same exam, and lets them be asked', async () => {
    const FFICM = 'gb-fficm-final';
    const everyone = {
      visibility: 'everyone',
      showProfession: true,
      showEducationLevel: true,
      showExamDate: true,
    };
    const amara = await candidate('Amara', 'Okafor');
    await candidate('Kwame', 'Mensah', {
      location: {
        countries: ['GB'],
        homeCountry: 'GB',
        regionId: 'london',
        timezone: 'Europe/London',
      },
    });
    // Both exams are in the Medical category; only Femi lets related exams find them.
    const femi = await candidate('Femi', 'Adeyemi', {
      exam: { exams: [{ examId: FFICM, month: '2027-09' }] },
      visibility: everyone,
    });
    const tolu = await candidate('Tolu', 'Bakare', {
      exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
    });

    type Card = {
      id: string;
      name: string;
      examId: string;
      matchKind: string;
      theirExamId: string;
      theirExamName: string;
      categoryName: string | null;
      reasons: { kind: string; text: string }[];
    };
    for (const query of ['', `?examId=${EXAM}`, '?recommended=true']) {
      const page = data<{ total: number; items: Card[] }>(
        await call('GET', `/partners/discover${query}`, amara.token),
      );
      expect(page.items.map((item) => [item.name, item.matchKind])).toEqual([
        ['Kwame Mensah', 'exact'],
        ['Femi Adeyemi', 'category'],
      ]);
      expect(page.items[0]?.reasons[0]?.text).toBe('Also preparing for Final FRCA in Sep 2027');
      expect(page.items[1]).toMatchObject({
        examId: EXAM,
        theirExamId: FFICM,
        theirExamName: 'FFICM Final',
        categoryName: 'Medical',
      });
      expect(page.items[1]?.reasons[0]?.text).toBe(
        'Preparing for a related exam: FFICM Final (Medical)',
      );
    }
    const profile = data<{ exam: { id: string }; exams: { id: string; related: boolean }[] }>(
      await call('GET', `/partners/candidates/${femi.id}`, amara.token),
    );
    expect(profile.exam.id).toBe(FFICM);
    expect(profile.exams).toEqual([expect.objectContaining({ id: FFICM, related: true })]);
    expect((await call('GET', `/partners/candidates/${tolu.id}`, amara.token)).statusCode).toBe(
      404,
    );

    // A request names the sender's exam; a related exam is enough when they allow it.
    const asked = await call('POST', '/partners/requests', amara.token, {
      recipientId: femi.id,
      examId: EXAM,
    });
    expect(asked.statusCode).toBe(201);
    const hidden = await call('POST', '/partners/requests', amara.token, {
      recipientId: tolu.id,
      examId: EXAM,
    });
    expect(errorOf(hidden).code).toBe('PARTNER_NOT_FOUND');

    const finished = data<{ matches: { displayName: string; matchKind: string }[] }>(
      await call('POST', '/onboarding/finish', amara.token),
    );
    expect(finished.matches.map((match) => [match.displayName, match.matchKind])).toEqual([
      ['Kwame Mensah', 'exact'],
      ['Femi Adeyemi', 'category'],
    ]);

    const token = await admin();
    type Check = {
      matchKind: string | null;
      examId: string | null;
      secondExamId: string | null;
      relatedExams: { first: { id: string }; second: { id: string }; category: string }[];
      first: { exams: { id: string; category: string | null }[] };
      firstSeesSecond: { visible: boolean; reasons: string[] };
    };
    const related = data<Check>(
      await call('POST', '/admin/matching/check', token, {
        firstUserId: amara.id,
        secondUserId: femi.id,
      }),
    );
    expect(related).toMatchObject({
      matchKind: 'category',
      examId: EXAM,
      secondExamId: FFICM,
      firstSeesSecond: { visible: true, reasons: [] },
    });
    expect(related.relatedExams).toEqual([
      {
        first: { id: EXAM, name: 'Final FRCA' },
        second: { id: FFICM, name: 'FFICM Final' },
        category: 'Medical',
      },
    ]);
    expect(related.first.exams).toEqual([{ id: EXAM, name: 'Final FRCA', category: 'Medical' }]);
    const keptToOwnExam = data<Check>(
      await call('POST', '/admin/matching/check', token, {
        firstUserId: amara.id,
        secondUserId: tolu.id,
      }),
    );
    expect(keptToOwnExam.matchKind).toBeNull();
    expect(keptToOwnExam.firstSeesSecond.reasons).toEqual([
      'Only shown to their own exam (related exam, not shared)',
    ]);
  });

  it('shows About you on the profile as plain text', async () => {
    const chidi = await candidate('Chidi', 'Okafor', {
      profession: {
        professionId: 'medical-doctor',
        educationLevelId: null,
        about: 'Happy to be the examiner.\nPharmacology on Tuesdays.',
      },
    });
    const amara = await candidate('Amara', 'Okafor');
    const profile = data<{ about: string | null }>(
      await call('GET', `/partners/candidates/${chidi.id}`, amara.token),
    );
    expect(profile.about).toBe('Happy to be the examiner.\nPharmacology on Tuesdays.');
    const without = data<{ about: string | null }>(
      await call('GET', `/partners/candidates/${amara.id}`, chidi.token),
    );
    expect(without.about).toBeNull();
  });

  it('shows when someone is available to study on their profile, unless they keep it private', async () => {
    type Window = { date: string; slot: string; start: string; startsAt: string | null };
    type Availability = { visible: boolean; timezone: string | null; windows: Window[] };
    const chidi = await candidate('Chidi', 'Okafor');
    const amara = await candidate('Amara', 'Okafor');
    const profile = data<{ availability: Availability; examDays: string[] }>(
      await call('GET', `/partners/candidates/${chidi.id}`, amara.token),
    );
    expect(profile.availability.visible).toBe(true);
    expect(profile.availability.timezone).toBe('Europe/London');
    expect(profile.availability.windows).toEqual([
      expect.objectContaining({
        date: '2027-09-14',
        slot: 'evening',
        start: '18:00',
        startsAt: '2027-09-14T17:00:00.000Z',
      }),
      expect.objectContaining({ date: '2027-09-16', startsAt: '2027-09-16T17:00:00.000Z' }),
    ]);
    expect(profile.examDays).toEqual(['2027-09-14', '2027-09-16']);

    await patchAnswers(chidi.id, (answers) => ({
      ...answers,
      visibility: { ...(answers.visibility as object), showAvailability: false },
    }));
    const hidden = data<{ availability: Availability; examDays: string[] }>(
      await call('GET', `/partners/candidates/${chidi.id}`, amara.token),
    );
    expect(hidden.availability).toEqual({ visible: false, timezone: null, windows: [] });
    expect(hidden.examDays).toEqual([]);
  });

  it('suggests up to three of the sender’s own times with a request, both free first', async () => {
    type Time = { date: string; slot: string; start: string; end: string; bothFree: boolean };
    const later = { date: '2027-09-20', slot: 'morning', start: '09:00', end: '11:00' };
    const amara = await candidate('Amara', 'Okafor', {
      'exam-days': { days: [...DAYS.days, later] },
    });
    const chidi = await candidate('Chidi', 'Okafor');
    const kwame = await candidate('Kwame', 'Mensah');

    const times = data<{ timezone: string; items: Time[] }>(
      await call('GET', `/partners/candidates/${chidi.id}/times`, amara.token),
    );
    expect(times.timezone).toBe('Europe/London');
    expect(times.items.map((item) => [item.date, item.bothFree])).toEqual([
      ['2027-09-14', true],
      ['2027-09-16', true],
      ['2027-09-20', false],
    ]);
    expect(
      (await call('GET', `/partners/candidates/${amara.id}/times`, amara.token)).statusCode,
    ).toBe(404);

    const pick = ({ date, slot, start, end }: Time) => ({ date, slot, start, end });
    const send = (suggestedTimes: object[], to = chidi) =>
      call('POST', '/partners/requests', amara.token, {
        recipientId: to.id,
        examId: EXAM,
        suggestedTimes,
      });
    const four = [...times.items.map(pick), { ...later, start: '10:00' }];
    expect((await send(four)).statusCode).toBe(400);
    const notMine = await send([{ ...later, start: '10:00' }]);
    expect(notMine.statusCode).toBe(400);
    expect(errorOf(notMine).details?.[0]).toEqual({
      field: 'suggestedTimes',
      issue: 'not_available',
    });
    expect((await send([{ ...later, date: '<b>2027</b>' }])).statusCode).toBe(400);
    expect((await send([{ ...later, note: 'extra' }])).statusCode).toBe(400);

    const sent = await send(times.items.slice(0, 2).map(pick));
    expect(sent.statusCode).toBe(201);
    expect(data<{ suggestedTimes: Time[] }>(sent).suggestedTimes).toHaveLength(2);
    const received = data<{ received: { suggestedTimes: Time[] }[] }>(
      await call('GET', '/partners/requests', chidi.token),
    ).received;
    expect(received[0]?.suggestedTimes).toEqual([
      expect.objectContaining({
        date: '2027-09-14',
        start: '18:00',
        startsAt: '2027-09-14T17:00:00.000Z',
        bothFree: true,
      }),
      expect.objectContaining({ date: '2027-09-16', bothFree: true }),
    ]);

    // Older webapps send none: the request works and lists no times.
    const plain = await call('POST', '/partners/requests', amara.token, {
      recipientId: kwame.id,
      examId: EXAM,
    });
    expect(plain.statusCode).toBe(201);
    expect(data<{ suggestedTimes: Time[] }>(plain).suggestedTimes).toEqual([]);
  });

  it('lists two people on the same exam to each other whatever their score', async () => {
    // Only the required steps (Where you are, Your exam), in countries far apart.
    const requiredOnly = (homeCountry: string, timezone: string) => () => ({
      location: { countries: ['GB', homeCountry], homeCountry, regionId: 'all', timezone },
      exam: { exams: [{ examId: EXAM, month: null }] },
    });
    const kwame = await candidate('Kwame', 'Mensah');
    await patchAnswers(kwame.id, requiredOnly('AU', 'Australia/Sydney'));
    // Everything answered: subjects and weak areas score 0 against someone without any.
    const amara = await candidate('Amara', 'Okafor', {
      profession: { professionId: 'lawyer', educationLevelId: null },
    });

    const seenByAmara = data<{ items: { name: string; match: number }[] }>(
      await call('GET', '/partners/discover', amara.token),
    ).items;
    expect(seenByAmara.map((item) => item.name)).toEqual(['Kwame Mensah']);
    expect(seenByAmara[0]?.match).toBeLessThan(40);
    expect(names(await call('GET', '/partners/discover', kwame.token))).toEqual(['Amara Okafor']);
    expect((await call('GET', `/partners/candidates/${kwame.id}`, amara.token)).statusCode).toBe(
      200,
    );
    // Recommendations prefer people at or above the minimum score, but with nobody there
    // the best of the rest still fill Home's Recommended partners.
    expect(names(await call('GET', '/partners/discover?recommended=true', amara.token))).toEqual([
      'Kwame Mensah',
    ]);
  });

  it('keeps one connection per pair across every shared exam', async () => {
    const PRIMARY = 'gb-primary-frca';
    const twoExams = {
      exam: {
        exams: [
          { examId: EXAM, month: '2027-09' },
          { examId: PRIMARY, month: '2027-03' },
        ],
      },
    };
    const chidi = await candidate('Chidi', 'Obi', twoExams);
    const sarah = await candidate('Sarah', 'King', twoExams);
    const amara = await candidate('Amara', 'Okafor', twoExams);
    const onPrimary = (token: string) => call('GET', `/partners/discover?examId=${PRIMARY}`, token);
    const ask = (from: Person, to: Person, examId: string) =>
      call('POST', '/partners/requests', from.token, { recipientId: to.id, examId });

    // Amara and Chidi connect on the Final FRCA.
    expect((await ask(amara, chidi, EXAM)).statusCode).toBe(201);
    const [received] = data<{ received: { id: string }[] }>(
      await call('GET', '/partners/requests', chidi.token),
    ).received;
    expect(
      (await call('POST', `/partners/requests/${received?.id}/accept`, chidi.token)).statusCode,
    ).toBe(201);

    // Chidi never shows again: not on the Primary FRCA, All my exams or Home, either way.
    for (const [viewer, other] of [
      [amara, 'Chidi Obi'],
      [chidi, 'Amara Okafor'],
    ] as const) {
      expect(names(await onPrimary(viewer.token))).not.toContain(other);
      expect(names(await call('GET', '/partners/discover', viewer.token))).not.toContain(other);
      expect(
        names(await call('GET', '/partners/discover?recommended=true', viewer.token)),
      ).not.toContain(other);
    }
    expect(errorOf(await ask(amara, chidi, PRIMARY)).code).toBe('ALREADY_CONNECTED');
    expect(errorOf(await ask(chidi, amara, PRIMARY)).code).toBe('ALREADY_CONNECTED');

    // A request on one exam shows as Requested on the other and blocks a second one.
    expect((await ask(amara, sarah, EXAM)).statusCode).toBe(201);
    const sarahOnPrimary = data<{ items: { id: string; relation: string }[] }>(
      await onPrimary(amara.token),
    ).items.find((item) => item.id === sarah.id);
    expect(sarahOnPrimary?.relation).toBe('requested');
    expect(errorOf(await ask(amara, sarah, PRIMARY)).code).toBe('ALREADY_REQUESTED');
    expect(errorOf(await ask(sarah, amara, PRIMARY)).code).toBe('ALREADY_REQUESTED');
    // Sarah answers Amara in Requests, so neither Discover nor Home lists Amara to her meanwhile.
    for (const path of [
      `/partners/discover?examId=${PRIMARY}`,
      `/partners/discover?examId=${EXAM}`,
      '/partners/discover',
      '/partners/discover?recommended=true',
    ]) {
      expect(names(await call('GET', path, sarah.token))).not.toContain('Amara Okafor');
    }
  });

  it('shows partners every exam the other prepares for, marking the shared ones', async () => {
    const PRIMARY = 'gb-primary-frca';
    const FFICM = 'gb-fficm-final';
    const chidi = await candidate('Chidi', 'Obi', {
      exam: {
        exams: [
          { examId: EXAM, month: '2027-09' },
          { examId: FFICM, month: '2027-05' },
        ],
      },
    });
    const amara = await candidate('Amara', 'Okafor', {
      exam: {
        exams: [
          { examId: EXAM, month: '2027-09' },
          { examId: PRIMARY, month: null },
        ],
      },
    });
    type Exam = { id: string; name: string; date: string | null; shared: boolean };
    const profileExams = async () =>
      data<{ exams: Exam[] }>(await call('GET', `/partners/candidates/${chidi.id}`, amara.token))
        .exams;

    // Not partners yet: only the exam they share.
    expect((await profileExams()).map((exam) => exam.id)).toEqual([EXAM]);

    expect(
      (
        await call('POST', '/partners/requests', amara.token, {
          recipientId: chidi.id,
          examId: EXAM,
        })
      ).statusCode,
    ).toBe(201);
    const [received] = data<{ received: { id: string }[] }>(
      await call('GET', '/partners/requests', chidi.token),
    ).received;
    const accepted = data<{ exams: Exam[] }>(
      await call('POST', `/partners/requests/${received?.id}/accept`, chidi.token),
    );
    // Chidi sees Amara's exams, the Final FRCA marked shared.
    expect(accepted.exams.map((exam) => [exam.id, exam.shared])).toEqual([
      [EXAM, true],
      [PRIMARY, false],
    ]);

    const fficm = { id: FFICM, shared: false, date: 'May 2027' };
    expect(await profileExams()).toEqual([
      { id: EXAM, name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
      expect.objectContaining(fficm),
    ]);
    const [listed] = data<{ items: { exams: Exam[] }[] }>(
      await call('GET', '/partners', amara.token),
    ).items;
    expect(listed?.exams).toEqual([
      { id: EXAM, name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
      expect.objectContaining(fficm),
    ]);

    // Chidi hides their exam date: the months go, the exams stay.
    await patchAnswers(chidi.id, (answers) => ({
      ...answers,
      visibility: {
        visibility: 'same-exam',
        showProfession: true,
        showEducationLevel: true,
        showExamDate: false,
      },
    }));
    expect((await profileExams()).map((exam) => [exam.id, exam.date])).toEqual([
      [EXAM, null],
      [FFICM, null],
    ]);
  });

  it('shows online only as Messages does and sorts by completed sessions', async () => {
    const chidi = await candidate('Chidi', 'Obi');
    const sarah = await candidate('Sarah', 'King');
    const grace = await candidate('Grace', 'Adeyemi');
    const amara = await candidate('Amara', 'Okafor');
    await t.prisma.user.updateMany({
      where: { id: { in: [chidi.id, sarah.id] } },
      data: { lastActiveAt: new Date() },
    });
    await t.prisma.user.update({ where: { id: sarah.id }, data: { showOnlineStatus: false } });

    type Card = { id: string; isOnline: boolean; sessions: number };
    const cards = async (query = '') =>
      data<{ items: Card[] }>(await discover(amara.token, query)).items;
    const onlineOf = (list: Card[]) =>
      Object.fromEntries(list.map((card) => [card.id, card.isOnline]));
    expect(onlineOf(await cards())).toEqual({
      [chidi.id]: true,
      [sarah.id]: false,
      [grace.id]: false,
    });
    expect((await cards('&sort=online'))[0]?.id).toBe(chidi.id);
    const profile = (id: string) =>
      call('GET', `/partners/candidates/${id}`, amara.token).then((r) => data<Card>(r));
    expect((await profile(sarah.id)).isOnline).toBe(false);
    expect((await profile(chidi.id)).isOnline).toBe(true);
    // Offline people show when they were last seen, as Messages does; hidden people show nothing.
    const seen = new Date(Date.now() - 2 * 3_600_000);
    await t.prisma.user.update({ where: { id: grace.id }, data: { lastSeenAt: seen } });
    type Presence = { isOnline: boolean; lastSeenAt: string | null; presenceVisible: boolean };
    const presenceOf = (list: (Card & Presence)[]) =>
      Object.fromEntries(
        list.map((card) => [card.id, [card.isOnline, card.lastSeenAt, card.presenceVisible]]),
      );
    const withPresence = async () =>
      data<{ items: (Card & Presence)[] }>(await discover(amara.token)).items;
    expect(presenceOf(await withPresence())).toEqual({
      [chidi.id]: [true, null, true],
      [sarah.id]: [false, null, false],
      [grace.id]: [false, seen.toISOString(), true],
    });
    expect(await profile(grace.id).then((p) => (p as unknown as Presence).lastSeenAt)).toBe(
      seen.toISOString(),
    );
    // Hiding your own status hides everyone else's from you too.
    await t.prisma.user.update({ where: { id: amara.id }, data: { showOnlineStatus: false } });
    expect(Object.values(onlineOf(await cards()))).toEqual([false, false, false]);
    expect(Object.values(presenceOf(await withPresence()))).toEqual([
      [false, null, false],
      [false, null, false],
      [false, null, false],
    ]);
    expect((await profile(chidi.id)).isOnline).toBe(false);
    await t.prisma.user.update({ where: { id: amara.id }, data: { showOnlineStatus: true } });

    const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    await session(grace, chidi, ago(48), 'COMPLETED');
    await session(grace, sarah, ago(24), 'CONFIRMED');
    await session(grace, chidi, ago(-24), 'CONFIRMED');
    await session(sarah, chidi, ago(72), 'CANCELLED');
    const sorted = await cards('&sort=sessions');
    expect(sorted.map((card) => [card.id, card.sessions])).toEqual([
      [grace.id, 2],
      ...[
        [chidi.id, 1],
        [sarah.id, 1],
      ].sort(([a], [b]) => String(a).localeCompare(String(b))),
    ]);
    expect((await profile(grace.id)).sessions).toBe(2);
  });

  it('notifies requests and acceptances, never declines, and nobody blocked', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const sarah = await candidate('Sarah', 'King');
    type Notice = { type: string; title: string; body: string; href: string; actor: unknown };
    const notices = async (token: string) =>
      data<{ items: Notice[] }>(await call('GET', '/notifications', token)).items;

    await call('POST', '/partners/requests', amara.token, { recipientId: chidi.id, examId: EXAM });
    const [received] = await notices(chidi.token);
    expect(received).toMatchObject({
      type: 'partner.request-received',
      title: 'New partner request',
      body: 'Amara Okafor wants to be your study partner.',
      href: '/partners?tab=requests',
      actor: { id: amara.id, name: 'Amara Okafor' },
    });
    expect(await notices(amara.token)).toHaveLength(0);

    const [request] = data<{ received: { id: string }[] }>(
      await call('GET', '/partners/requests', chidi.token),
    ).received;
    await call('POST', `/partners/requests/${request?.id}/accept`, chidi.token);
    const [accepted] = await notices(amara.token);
    expect(accepted).toMatchObject({
      type: 'partner.request-accepted',
      body: 'Chidi Obi accepted your request. You can message them now.',
      href: '/partners?tab=partners',
    });

    // Declining is private: the sender hears nothing.
    await call('POST', '/partners/requests', sarah.token, { recipientId: amara.id, examId: EXAM });
    const [fromSarah] = data<{ received: { id: string }[] }>(
      await call('GET', '/partners/requests', amara.token),
    ).received;
    await call('POST', `/partners/requests/${fromSarah?.id}/decline`, amara.token);
    expect(await notices(sarah.token)).toHaveLength(0);

    // Push and email go through the worker, as for every other notice.
    expect(
      await t.prisma.notificationDelivery.count({
        where: { key: { startsWith: 'partner.' }, channel: 'inApp', status: 'delivered' },
      }),
    ).toBe(3);
  });

  it('keeps the note limit, the cooldown after a decline and the weekly allowance', async () => {
    const token = await admin();
    expect(
      (await settingsWith(token, { weeklyRequestLimit: 2, noteMaxLength: 50 })).statusCode,
    ).toBe(200);
    const sarah = await candidate('Sarah', 'King');
    const chidi = await candidate('Chidi', 'Obi');
    const grace = await candidate('Grace', 'Adeyemi');
    const amara = await candidate('Amara', 'Okafor');

    const long = await call('POST', '/partners/requests', amara.token, {
      recipientId: sarah.id,
      examId: EXAM,
      note: 'x'.repeat(51),
    });
    expect(errorOf(long).details).toEqual([{ field: 'note', issue: 'too_long' }]);

    expect(
      (
        await call('POST', '/partners/requests', amara.token, {
          recipientId: sarah.id,
          examId: EXAM,
        })
      ).statusCode,
    ).toBe(201);
    const [received] = data<{ received: { id: string }[] }>(
      await call('GET', '/partners/requests', sarah.token),
    ).received;
    expect(
      (await call('POST', `/partners/requests/${received?.id}/decline`, sarah.token)).statusCode,
    ).toBe(204);
    const cooldown = await call('POST', '/partners/requests', amara.token, {
      recipientId: sarah.id,
      examId: EXAM,
    });
    expect(errorOf(cooldown).code).toBe('REQUEST_COOLDOWN');

    expect(
      (
        await call('POST', '/partners/requests', amara.token, {
          recipientId: chidi.id,
          examId: EXAM,
        })
      ).statusCode,
    ).toBe(201);
    const limited = await call('POST', '/partners/requests', amara.token, {
      recipientId: grace.id,
      examId: EXAM,
    });
    expect(limited.statusCode).toBe(429);
    expect(errorOf(limited)).toMatchObject({
      code: 'REQUEST_LIMIT_REACHED',
      meta: { limit: 2, used: 2 },
    });
    expect(await t.prisma.matchingEvent.count({ where: { kind: 'LIMIT_REACHED' } })).toBe(1);

    const [sentToChidi] = data<{ sent: { id: string }[] }>(
      await call('GET', '/partners/requests', amara.token),
    ).sent;
    expect(
      (await call('DELETE', `/partners/requests/${sentToChidi?.id}`, amara.token)).statusCode,
    ).toBe(204);
    expect(
      data<{ allowance: { used: number } }>(await call('GET', '/partners/overview', amara.token))
        .allowance.used,
    ).toBe(2);

    await t.prisma.user.update({ where: { id: amara.id }, data: { emailVerifiedAt: null } });
    const unverified = await call('POST', '/partners/requests', amara.token, {
      recipientId: grace.id,
      examId: EXAM,
    });
    expect(errorOf(unverified).code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('expires requests past their expiry', async () => {
    const chidi = await candidate('Chidi', 'Obi');
    const amara = await candidate('Amara', 'Okafor');
    await call('POST', '/partners/requests', amara.token, { recipientId: chidi.id, examId: EXAM });
    await t.prisma.connectionRequest.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(
      data<{ received: unknown[] }>(await call('GET', '/partners/requests', chidi.token)).received,
    ).toEqual([]);
    expect((await t.prisma.connectionRequest.findFirstOrThrow()).status).toBe('EXPIRED');
  });

  it('hides blocked people both ways, lists blocks and takes reports', async () => {
    const chidi = await candidate('Chidi', 'Obi');
    const amara = await candidate('Amara', 'Okafor');
    await call('POST', '/partners/requests', chidi.token, { recipientId: amara.id, examId: EXAM });

    expect(
      (
        await call('POST', '/partners/blocks', amara.token, {
          userId: chidi.id,
          source: 'requests',
        })
      ).statusCode,
    ).toBe(204);
    expect(names(await discover(amara.token))).toEqual([]);
    expect(names(await discover(chidi.token))).toEqual([]);
    expect((await call('GET', `/partners/candidates/${chidi.id}`, amara.token)).statusCode).toBe(
      404,
    );
    expect((await t.prisma.connectionRequest.findFirstOrThrow()).status).toBe('WITHDRAWN');
    const blocks = data<{ items: { name: string; source: string }[] }>(
      await call('GET', '/partners/blocks', amara.token),
    );
    expect(blocks.items).toEqual([
      expect.objectContaining({ name: 'Chidi Obi', source: 'requests' }),
    ]);

    expect((await call('DELETE', `/partners/blocks/${chidi.id}`, amara.token)).statusCode).toBe(
      204,
    );
    expect(names(await discover(amara.token))).toEqual(['Chidi Obi']);
    // The block alerted Moderation, and unblocking kept the record.
    const blocked = await t.prisma.moderationCase.findFirstOrThrow();
    expect(blocked).toMatchObject({ subjectId: chidi.id, reason: 'BLOCKED', severity: 'LOW' });
    expect(await t.prisma.moderationBlockSignal.findFirstOrThrow()).toMatchObject({
      blockerId: amara.id,
      blockedId: chidi.id,
      source: 'REQUESTS',
      caseId: blocked.id,
      unblockedAt: expect.any(Date) as unknown,
    });

    const report = await call('POST', '/partners/reports', amara.token, {
      userId: chidi.id,
      reason: 'no-show',
      details: 'Missed three sessions.',
      alsoBlock: true,
    });
    expect(report.statusCode).toBe(204);
    expect(await t.prisma.userReport.findFirstOrThrow()).toMatchObject({
      reason: 'NO_SHOW',
      status: 'OPEN',
      reporterId: amara.id,
    });
    expect(
      await t.prisma.userBlock.count({ where: { blockerId: amara.id, source: 'PARTNERS' } }),
    ).toBe(1);
    // The report joined the open case and the block sent with it adds no second alert.
    expect(await t.prisma.moderationCase.count()).toBe(1);
    expect(await t.prisma.moderationCase.findFirstOrThrow()).toMatchObject({ reason: 'NO_SHOW' });
    const signals = await t.prisma.moderationBlockSignal.findMany({
      orderBy: { createdAt: 'asc' },
    });
    expect(signals.map((row) => row.withReport)).toEqual([false, true]);
    expect(await t.prisma.moderationCaseEvent.count({ where: { kind: 'BLOCK_ADDED' } })).toBe(1);
    const self = await call('POST', '/partners/reports', amara.token, {
      userId: amara.id,
      reason: 'spam',
      alsoBlock: false,
    });
    expect(self.statusCode).toBe(400);
  });
});

describe('Admin matching', () => {
  it('reads and checks the rules, saves them and audits the change', async () => {
    const token = await admin();
    const initial = data<{ settings: { weights: Record<string, number> }; updatedBy: null }>(
      await call('GET', '/admin/matching/settings', token),
    );
    expect(initial.settings.weights.exam).toBe(25);
    expect(initial.updatedBy).toBeNull();

    const bad = await settingsWith(token, {
      weights: {
        exam: 50,
        availability: 25,
        subjects: 15,
        weakAreas: 15,
        timezone: 10,
      },
      minimumScore: 70,
    });
    expect(bad.statusCode).toBe(400);
    expect(errorOf(bad).details).toEqual([
      { field: 'weights', issue: 'sum' },
      { field: 'minimumScore', issue: 'below_good' },
    ]);
    const malformed = await call('PUT', '/admin/matching/settings', token, { weights: 'heavy' });
    expect(malformed.statusCode).toBe(400);

    const saved = await settingsWith(token, { minimumScore: 30, sortOptions: ['best', 'online'] });
    expect(
      data<{ settings: { minimumScore: number }; updatedBy: { name: string } }>(saved),
    ).toMatchObject({
      settings: { minimumScore: 30 },
      updatedBy: { name: 'Daniel Ubani' },
    });
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.matching.settings_updated' },
    });
    expect(audit.metadata).toEqual({ changed: ['minimumScore', 'sortOptions'] });
    const amara = await candidate('Amara', 'Okafor');
    expect(
      data<{ rules: { sortOptions: string[] } }>(
        await call('GET', '/partners/overview', amara.token),
      ).rules.sortOptions,
    ).toEqual(['best', 'online']);
  });

  it('accepts and ignores the removed Discover defaults from older dashboards', async () => {
    const token = await admin();
    const current = data<{ settings: Record<string, unknown>; defaults: Record<string, unknown> }>(
      await call('GET', '/admin/matching/settings', token),
    );
    expect(current.settings).not.toHaveProperty('discoverDefaults');
    expect(current.defaults).not.toHaveProperty('discoverDefaults');
    const old = { matchSchedule: true, timezone: 'near', onlyMyCountry: true };
    const saved = await call('PUT', '/admin/matching/settings', token, {
      ...current.settings,
      pageSize: 12,
      discoverDefaults: old,
    });
    expect(saved.statusCode).toBe(200);
    expect(data<{ settings: object }>(saved).settings).not.toHaveProperty('discoverDefaults');
    const row = await t.prisma.matchingSettings.findUniqueOrThrow({ where: { id: 1 } });
    expect(row.rules).not.toHaveProperty('discoverDefaults');
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.matching.settings_updated' },
    });
    expect(audit.metadata).toEqual({ changed: ['pageSize'] });
    // Still a type check: it must be an object when sent.
    const wrong = await call('PUT', '/admin/matching/settings', token, {
      ...current.settings,
      discoverDefaults: 'near',
    });
    expect(wrong.statusCode).toBe(400);

    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const draft = await call('POST', '/admin/matching/check', token, {
      firstUserId: amara.id,
      secondUserId: chidi.id,
      settings: { ...current.settings, discoverDefaults: old },
    });
    expect(draft.statusCode).toBe(200);
  });

  it('loads rules saved with the old profession weight without it, scaled back up to 100', async () => {
    const token = await admin();
    const legacy = {
      exam: 40,
      availability: 20,
      subjects: 10,
      weakAreas: 10,
      profession: 20,
      timezone: 0,
    };
    await t.prisma.matchingSettings.upsert({
      where: { id: 1 },
      create: { id: 1, rules: { weights: legacy, minimumScore: 35 } },
      update: { rules: { weights: legacy, minimumScore: 35 } },
    });
    t.app.get(MatchingSettingsService).invalidate();
    type View = { settings: { weights: Record<string, number>; minimumScore: number } };
    const loaded = data<View>(await call('GET', '/admin/matching/settings', token)).settings;
    expect(loaded.weights).toEqual({
      exam: 50,
      availability: 25,
      subjects: 13,
      weakAreas: 12,
      timezone: 0,
    });
    expect(loaded.minimumScore).toBe(35);
    const defaults = data<{ defaults: View['settings'] }>(
      await call('GET', '/admin/matching/settings', token),
    ).defaults;
    expect(defaults.weights).toEqual({
      exam: 25,
      availability: 25,
      subjects: 20,
      weakAreas: 20,
      timezone: 10,
    });

    // Weights still at the old defaults load as the new defaults.
    const oldDefaults = {
      exam: 25,
      availability: 25,
      subjects: 15,
      weakAreas: 15,
      profession: 10,
      timezone: 10,
    };
    await t.prisma.matchingSettings.update({
      where: { id: 1 },
      data: { rules: { weights: oldDefaults } },
    });
    expect(
      data<View>(await call('GET', '/admin/matching/settings', token)).settings.weights,
    ).toEqual(defaults.weights);

    // The next save stores the weights without profession.
    expect((await settingsWith(token, { pageSize: 12 })).statusCode).toBe(200);
    const row = await t.prisma.matchingSettings.findUniqueOrThrow({ where: { id: 1 } });
    expect((row.rules as { weights: object }).weights).not.toHaveProperty('profession');
  });

  it('refuses a profession weight: matching is by exam only', async () => {
    const token = await admin();
    const current = data<{ settings: { weights: Record<string, number> } }>(
      await call('GET', '/admin/matching/settings', token),
    ).settings;
    const withProfession = { ...current.weights, exam: 15, profession: 10 };
    const saved = await call('PUT', '/admin/matching/settings', token, {
      ...current,
      weights: withProfession,
    });
    expect(saved.statusCode).toBe(400);
    expect(errorOf(saved).code).toBe('VALIDATION_FAILED');
    expect(errorOf(saved).details).toContainEqual({
      field: 'weights.profession',
      issue: 'whitelistValidation',
    });
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const preview = await call('POST', '/admin/matching/check', token, {
      firstUserId: amara.id,
      secondUserId: chidi.id,
      settings: { ...current, weights: withProfession },
    });
    expect(preview.statusCode).toBe(400);
  });

  it('needs matching.manage to change the rules', async () => {
    const token = await admin(VIEWER, [await viewerRole()]);
    expect((await call('GET', '/admin/matching/settings', token)).statusCode).toBe(200);
    expect((await settingsWith(token, { pageSize: 12 })).statusCode).toBe(403);
  });

  it('explains a pair in the Match checker, with a draft preview', async () => {
    const token = await admin();
    const amara = await candidate('Amara', 'Okafor');
    const hidden = await candidate('Hidden', 'Person', {
      visibility: {
        visibility: 'invite-only',
        showProfession: true,
        showEducationLevel: true,
        showExamDate: true,
      },
    });
    type Check = {
      first: { name: string; email: string };
      percent: number;
      factors: { key: string; contribution: number }[];
      firstSeesSecond: { visible: boolean; reasons: string[] };
      secondSeesFirst: { visible: boolean };
    };
    const check = data<Check>(
      await call('POST', '/admin/matching/check', token, {
        firstUserId: amara.id,
        secondUserId: hidden.id,
      }),
    );
    expect(check.first).toEqual(
      expect.objectContaining({ name: 'Amara Okafor', email: 'a•••@e•••.com' }),
    );
    expect(check.percent).toBeGreaterThan(0);
    expect(check.factors.map((factor) => factor.key)).toEqual([
      'exam',
      'availability',
      'subjects',
      'weakAreas',
      'timezone',
    ]);
    expect(check.firstSeesSecond).toEqual({ visible: false, reasons: ['They chose invite only'] });
    expect(check.secondSeesFirst.visible).toBe(true);

    const current = data<{ settings: Record<string, unknown> }>(
      await call('GET', '/admin/matching/settings', token),
    ).settings;
    const draft = {
      ...current,
      minimumScore: 59,
      ratings: { excellent: 99, veryGood: 98, good: 97 },
    };
    const preview = data<Check>(
      await call('POST', '/admin/matching/check', token, {
        firstUserId: amara.id,
        secondUserId: hidden.id,
        settings: draft,
      }),
    );
    expect(preview.percent).toBe(check.percent);
    expect(
      (
        await call('POST', '/admin/matching/check', token, {
          firstUserId: amara.id,
          secondUserId: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
        })
      ).statusCode,
    ).toBe(404);
  });

  it('lists every shared exam in the Match checker, marking whose primary exam each is', async () => {
    const token = await admin();
    const PRIMARY = 'gb-primary-frca';
    const FFICM = 'gb-fficm-final';
    const month = (examId: string) => ({ examId, month: null });
    // Sarah's primary exam is Final FRCA; Femi's is Primary FRCA. They share three.
    const sarah = await candidate('Sarah', 'Okafor', {
      exam: { exams: [month(EXAM), month(PRIMARY), month(FFICM)] },
    });
    const femi = await candidate('Femi', 'Bello', {
      exam: { exams: [month(PRIMARY), month(FFICM), month(EXAM), month('gb-mrcp-uk-part-1')] },
    });
    type Check = {
      sharedExams: { id: string; name: string; primaryFor: string[] }[];
      sharedCount: number;
      examId: string | null;
      factors: { key: string; detail: string }[];
    };
    const check = data<Check>(
      await call('POST', '/admin/matching/check', token, {
        firstUserId: sarah.id,
        secondUserId: femi.id,
      }),
    );
    // In the first person's order, as Discover lists them.
    expect(check.sharedExams).toEqual([
      { id: EXAM, name: 'Final FRCA', primaryFor: ['first'] },
      { id: PRIMARY, name: 'Primary FRCA', primaryFor: ['second'] },
      { id: FFICM, name: 'FFICM Final', primaryFor: [] },
    ]);
    expect(check.sharedCount).toBe(3);
    // Scored on the first person's primary exam, counting the other shared exams.
    expect(check.examId).toBe(EXAM);
    expect(check.factors.find((factor) => factor.key === 'exam')?.detail).toBe(
      'Same exam: Final FRCA, and 2 more shared exams',
    );

    // The same primary exam for both is marked for both.
    const chidi = await candidate('Chidi', 'Obi', { exam: { exams: [month(EXAM)] } });
    const both = data<Check>(
      await call('POST', '/admin/matching/check', token, {
        firstUserId: sarah.id,
        secondUserId: chidi.id,
      }),
    );
    expect(both.sharedExams).toEqual([
      { id: EXAM, name: 'Final FRCA', primaryFor: ['first', 'second'] },
    ]);
    expect(both.sharedCount).toBe(1);
    expect(both.factors.find((factor) => factor.key === 'exam')?.detail).toBe(
      'Same exam: Final FRCA',
    );
  });

  it('reports activity, the request log without notes, the CSV and a user’s matching', async () => {
    const token = await admin();
    const chidi = await candidate('Chidi', 'Obi');
    const amara = await candidate('Amara', 'Okafor');
    await discover(amara.token);
    await call('GET', `/partners/candidates/${chidi.id}`, amara.token);
    await call('POST', '/partners/requests', amara.token, {
      recipientId: chidi.id,
      examId: EXAM,
      note: 'Private words',
    });
    const [received] = data<{ received: { id: string }[] }>(
      await call('GET', '/partners/requests', chidi.token),
    ).received;
    await call('POST', `/partners/requests/${received?.id}/accept`, chidi.token);

    type Activity = {
      totals: { sent: number; accepted: number; acceptanceRate: number; newConnections: number };
      funnel: { key: string; users: number }[];
      daily: { sent: number }[];
      scoreBands: { band: string; sent: number }[];
      exams: { examId: string; candidates: number; withoutMatches: number }[];
    };
    const activity = data<Activity>(await call('GET', '/admin/matching/activity?period=7d', token));
    expect(activity.totals).toMatchObject({
      sent: 1,
      accepted: 1,
      acceptanceRate: 1,
      newConnections: 1,
    });
    expect(activity.funnel.map((step) => step.users)).toEqual([1, 1, 1, 1]);
    expect(activity.daily).toHaveLength(7);
    expect(activity.daily.reduce((sum, day) => sum + day.sent, 0)).toBe(1);
    // 80%: same exam, study days, subjects and time zone, but not strong in Amara's weak area.
    expect(activity.scoreBands.find((band) => band.band === 'veryGood')?.sent).toBe(1);
    expect(activity.exams).toEqual([
      { examId: EXAM, name: 'Final FRCA', candidates: 2, withoutMatches: 0 },
    ]);
    expect((await call('GET', '/admin/matching/activity?period=1y', token)).statusCode).toBe(400);

    const today = data<Activity & { bucket: string }>(
      await call('GET', '/admin/matching/activity?period=today', token),
    );
    expect(today.bucket).toBe('hour');
    expect(today.totals.sent).toBe(1);
    expect(today.daily.reduce((sum, hour) => sum + hour.sent, 0)).toBe(1);

    const day = new Date().toISOString().slice(0, 10);
    const custom = data<Activity & { bucket: string }>(
      await call('GET', `/admin/matching/activity?period=custom&from=2026-01-01&to=${day}`, token),
    );
    expect(custom.bucket).toBe('day');
    expect(custom.totals.sent).toBe(1);
    const reversed = await call(
      'GET',
      `/admin/matching/activity?period=custom&from=${day}&to=2026-01-01`,
      token,
    );
    expect(reversed.statusCode).toBe(400);
    expect(errorOf(reversed)).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'from', issue: 'after_to' }],
    });
    expect((await call('GET', '/admin/matching/activity?period=custom', token)).statusCode).toBe(
      400,
    );

    const log = data<{ items: Record<string, unknown>[]; total: number }>(
      await call('GET', '/admin/matching/requests?status=accepted&q=chidi', token),
    );
    expect(log.total).toBe(1);
    expect(log.items[0]).toMatchObject({
      sender: { name: 'Amara Okafor' },
      recipient: { name: 'Chidi Obi' },
      status: 'accepted',
      hasNote: true,
    });
    expect(log.items[0]).not.toHaveProperty('note');
    expect(JSON.stringify(log)).not.toContain('Private words');
    expect(
      data<{ total: number }>(await call('GET', '/admin/matching/requests?status=pending', token))
        .total,
    ).toBe(0);

    const csv = await call('GET', '/admin/matching/requests/export', token);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.split('\r\n')[0]).toBe(
      'Request ID,Sender,Recipient,Exam,Match %,Status,Sent,Answered,Expires,Has note',
    );
    expect(csv.body).toContain('Amara Okafor,Chidi Obi,Final FRCA');
    expect(csv.body).not.toContain('Private words');

    const mine = data<{
      allowance: { used: number; limit: number };
      partners: { name: string }[];
      requests: { direction: string; status: string; otherUser: { name: string } }[];
      exams: { name: string }[];
    }>(await call('GET', `/admin/users/${amara.id}/matching`, token));
    expect(mine).toMatchObject({
      allowance: { used: 1, limit: 5 },
      partners: [{ name: 'Chidi Obi' }],
      requests: [{ direction: 'sent', status: 'accepted', otherUser: { name: 'Chidi Obi' } }],
      exams: [{ name: 'Final FRCA' }],
    });
    expect((await call('GET', '/admin/users/nope/matching', token)).statusCode).toBe(404);
  });

  it('documents every endpoint under its tag', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, [string, string[]]> = {
      '/api/v1/partners/overview': ['Find partners', ['get']],
      '/api/v1/partners/discover': ['Find partners', ['get']],
      '/api/v1/partners/candidates/{id}': ['Find partners', ['get']],
      '/api/v1/partners/requests': ['Find partners', ['get', 'post']],
      '/api/v1/partners/requests/{id}/accept': ['Find partners', ['post']],
      '/api/v1/partners/requests/{id}/decline': ['Find partners', ['post']],
      '/api/v1/partners/requests/{id}': ['Find partners', ['delete']],
      '/api/v1/partners': ['Find partners', ['get']],
      '/api/v1/partners/{userId}': ['Find partners', ['delete']],
      '/api/v1/partners/blocks': ['Find partners', ['get', 'post']],
      '/api/v1/partners/blocks/{userId}': ['Find partners', ['delete']],
      '/api/v1/partners/reports': ['Find partners', ['post']],
      '/api/v1/admin/matching/settings': ['Admin matching', ['get', 'put']],
      '/api/v1/admin/matching/check': ['Admin matching', ['post']],
      '/api/v1/admin/matching/activity': ['Admin matching', ['get']],
      '/api/v1/admin/matching/requests': ['Admin matching', ['get']],
      '/api/v1/admin/matching/requests/export': ['Admin matching', ['get']],
      '/api/v1/admin/users/{id}/matching': ['Admin matching', ['get']],
    };
    for (const [path, [tag, methods]] of Object.entries(expected)) {
      const item = document.paths[path] as Record<string, { tags?: string[] }> | undefined;
      expect(item).toBeDefined();
      for (const method of methods) expect(item?.[method]?.tags).toEqual([tag]);
    }
    const send = (
      document.paths['/api/v1/partners/requests'] as Record<
        string,
        { responses: Record<string, unknown> }
      >
    ).post;
    expect(Object.keys(send?.responses ?? {})).toEqual(
      expect.arrayContaining(['201', '400', '401', '403', '404', '409', '429']),
    );

    // Matching is by exam only: no profession weight, and the education filter is deprecated.
    type Schema = { properties?: Record<string, { deprecated?: boolean }>; required?: string[] };
    const schemas = (document.components?.schemas ?? {}) as Record<string, Schema>;
    expect(Object.keys(schemas.MatchingWeightsDto?.properties ?? {})).toEqual([
      'exam',
      'availability',
      'subjects',
      'weakAreas',
      'timezone',
    ]);
    const discover = (
      document.paths['/api/v1/partners/discover'] as Record<
        string,
        { parameters?: { name: string; deprecated?: boolean }[] }
      >
    ).get;
    expect(discover?.parameters?.find((p) => p.name === 'education')?.deprecated).toBe(true);
  });
});
