import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { CatalogueStore } from '../../src/modules/catalogue/catalogue-store.service';
import { createTestApp, resetState, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const LOCATION = {
  countries: ['GB'],
  homeCountry: 'GB',
  regionId: 'london',
  timezone: 'Europe/London',
};
const EXAM_DAYS = {
  days: [{ date: '2027-09-15', slot: 'morning', start: '06:00', end: '12:00' }],
};

interface DirectoryExam {
  id: string;
  name: string;
  categoryId: string | null;
  preparing: number;
  isInMyExams: boolean;
}
interface MyExam {
  id: string;
  isPrimary: boolean;
  isListed: boolean;
  examMonth: string | null;
  examDays: string[];
  subjects: string[];
  weakAreas: string[];
}

let t: TestApp;

function request(
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  path: string,
  token?: string,
  body?: Record<string, unknown>,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const codeOf = (response: LightMyRequestResponse): string =>
  response.json<{ error: { code: string } }>().error.code;

async function candidate(email: string): Promise<{ id: string; token: string }> {
  const user = await t.prisma.user.create({
    data: { email, firstName: 'Amara', lastName: 'Okafor', emailVerifiedAt: new Date() },
  });
  const issued = await t.app
    .get(CandidateSessionService)
    .start(user, CONTEXT, { persistent: true });
  return { id: user.id, token: issued.view.accessToken };
}

/**
 * A finished candidate preparing for Final FRCA (main, picked in onboarding) and FFICM Final
 * (added in My exams: onboarding picks one exam).
 */
async function onboarded(email: string, timezone?: string): Promise<string> {
  const { id, token } = await candidate(email);
  await request('PUT', '/onboarding/steps/location', token, LOCATION);
  await request('PUT', '/onboarding/steps/profession', token, {
    professionId: 'medical-doctor',
    educationLevelId: null,
  });
  await request('PUT', '/onboarding/steps/exam', token, {
    exams: [{ examId: 'gb-final-frca', month: '2027-09' }],
  });
  await request('PUT', '/onboarding/steps/subjects', token, {
    subjects: ['Pharmacology'],
    weakAreas: ['Physics'],
  });
  await request('PUT', '/onboarding/steps/exam-days', token, EXAM_DAYS);
  expect((await request('POST', '/onboarding/finish', token)).statusCode).toBe(200);
  expect((await request('POST', '/me/exams', token, { examId: 'gb-fficm-final' })).statusCode).toBe(
    200,
  );
  if (timezone) {
    // A candidate living elsewhere: only the time zone matters for these counts.
    await t.prisma
      .$executeRaw`UPDATE candidate_onboarding SET answers = jsonb_set(answers, '{location,timezone}', to_jsonb(${timezone}::text)) WHERE user_id = ${id}::uuid`;
  }
  return token;
}

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('access', () => {
  it('needs a candidate access token', async () => {
    for (const path of ['/exams', '/exams/filters', '/exams/gb-final-frca', '/me/exams']) {
      expect((await request('GET', path)).statusCode).toBe(401);
    }
  });
});

describe('Exam directory', () => {
  it('offers categories, countries with exams, and starts at the profession’s category', async () => {
    const token = await onboarded('amara@example.com');
    const filters = data<{
      categories: { id: string; label: string }[];
      countries: { code: string; name: string }[];
      defaultCategory: string | null;
      homeCountry: string | null;
    }>(await request('GET', '/exams/filters', token));
    expect(filters.categories[0]).toEqual({ id: 'health', label: 'Medical' });
    expect(filters.categories.map((c) => c.id)).toEqual(
      expect.arrayContaining(['law', 'business-and-finance']),
    );
    expect(filters.countries.map((c) => c.code)).toEqual(
      expect.arrayContaining(['GB', 'US', 'NG']),
    );
    expect(filters).toMatchObject({ defaultCategory: 'health', homeCountry: 'GB' });

    const { token: fresh } = await candidate('bola@example.com');
    expect(
      data<{ defaultCategory: null }>(await request('GET', '/exams/filters', fresh)),
    ).toMatchObject({ defaultCategory: null, homeCountry: null });
  });

  it('filters by category, country and search, with counts and My exams marked', async () => {
    const token = await onboarded('amara@example.com');
    await onboarded('bola@example.com');
    const list = async (query: string) =>
      data<DirectoryExam[]>(await request('GET', `/exams${query}`, token));

    const frca = await list('?q=frca&country=gb');
    expect(frca.map((e) => e.id)).toEqual(['gb-final-frca', 'gb-primary-frca']);
    expect(frca[0]).toMatchObject({ preparing: 2, isInMyExams: true, categoryId: 'health' });
    expect(frca[1]).toMatchObject({ preparing: 0, isInMyExams: false });

    const law = await list('?category=law');
    expect(law.map((e) => e.id).sort()).toEqual(['gb-sqe1', 'us-uniform-bar-exam']);
    expect(await list('?q=royal%20college%20of%20anaesthetists&country=US')).toEqual([]);
    expect((await list('?q=Royal%20College%20of%20Anaesthetists')).map((e) => e.id)).toEqual([
      'gb-final-frca',
      'gb-primary-frca',
    ]);
    expect((await request('GET', '/exams?country=GBR', token)).statusCode).toBe(400);
  });

  it('shows an exam’s page with the timezone count and the candidate’s own plan', async () => {
    const token = await onboarded('amara@example.com');
    await onboarded('bola@example.com', 'Africa/Lagos');
    await onboarded('chidi@example.com', 'America/New_York');
    const page = data<{
      about: string;
      covers: string[];
      usualMonths: number[];
      preparing: number;
      inTimezone: number | null;
      myExam: MyExam | null;
    }>(await request('GET', '/exams/gb-final-frca', token));
    expect(page.about.length).toBeGreaterThan(0);
    expect(page.covers.length).toBeGreaterThan(0);
    expect(page.usualMonths.length).toBeGreaterThan(0);
    expect(page.preparing).toBe(3);
    expect(page.inTimezone).toBe(2);
    expect(page.myExam).toMatchObject({
      id: 'gb-final-frca',
      isPrimary: true,
      examMonth: '2027-09',
      examDays: ['2027-09-15'],
      subjects: ['Pharmacology'],
    });

    const other = data<{ myExam: null; inTimezone: number }>(
      await request('GET', '/exams/gb-plab-1', token),
    );
    expect(other).toMatchObject({ myExam: null, inTimezone: 0 });
    const missing = await request('GET', '/exams/gb-not-an-exam', token);
    expect(missing.statusCode).toBe(404);
  });

  it('hides a hidden exam from the directory, except from candidates who have it', async () => {
    const token = await onboarded('amara@example.com');
    const { token: other } = await candidate('bola@example.com');
    await t.prisma.catalogueExam.update({
      where: { id: 'gb-fficm-final' },
      data: { status: 'HIDDEN' },
    });
    t.app.get(CatalogueStore).invalidate();
    const ids = data<DirectoryExam[]>(await request('GET', '/exams?country=GB', token)).map(
      (e) => e.id,
    );
    expect(ids).not.toContain('gb-fficm-final');
    expect((await request('GET', '/exams/gb-fficm-final', token)).statusCode).toBe(200);
    expect((await request('GET', '/exams/gb-fficm-final', other)).statusCode).toBe(404);
    const mine = data<MyExam[]>(await request('GET', '/me/exams', token));
    expect(mine.find((e) => e.id === 'gb-fficm-final')?.isListed).toBe(false);
    const add = await request('POST', '/me/exams', other, { examId: 'gb-fficm-final' });
    expect(add.statusCode).toBe(404);
  });
});

describe('My exams', () => {
  it('lists the onboarding exams, the main one with its subjects and exam days', async () => {
    const token = await onboarded('amara@example.com');
    const exams = data<MyExam[]>(await request('GET', '/me/exams', token));
    expect(exams).toEqual([
      expect.objectContaining({
        id: 'gb-final-frca',
        isPrimary: true,
        isListed: true,
        examDays: ['2027-09-15'],
        subjects: ['Pharmacology'],
        weakAreas: ['Physics'],
      }),
      expect.objectContaining({
        id: 'gb-fficm-final',
        isPrimary: false,
        examDays: [],
        subjects: [],
      }),
    ]);
    expect(data<MyExam>(await request('GET', '/me/exams/gb-fficm-final', token)).id).toBe(
      'gb-fficm-final',
    );
    expect((await request('GET', '/me/exams/gb-plab-1', token)).statusCode).toBe(404);
  });

  it('adds exams from any country up to 1000, and adding twice changes nothing', async () => {
    const token = await onboarded('amara@example.com');
    const added = await request('POST', '/me/exams', token, { examId: 'us-usmle-step-1' });
    expect(added.statusCode).toBe(200);
    expect(data<MyExam[]>(added).map((e) => e.id)).toEqual([
      'gb-final-frca',
      'gb-fficm-final',
      'us-usmle-step-1',
    ]);
    const again = await request('POST', '/me/exams', token, { examId: 'us-usmle-step-1' });
    expect(data<MyExam[]>(again)).toHaveLength(3);
    const plab = await request('POST', '/me/exams', token, { examId: 'gb-plab-1' });
    expect(data<MyExam[]>(plab)).toHaveLength(4);
    // The Exam directory shows it in My exams (before the list is filled below).
    const directory = data<DirectoryExam[]>(
      await request('GET', '/exams?q=usmle%20step%201', token),
    );
    expect(directory[0]).toMatchObject({ isInMyExams: true, preparing: 1 });
    // Fill the list to 1000 directly (adding them one by one would take a thousand calls).
    const full = Array.from({ length: 1000 }, (_, n) =>
      n === 0 ? { examId: 'gb-final-frca', month: null } : { examId: `filler-${n}`, month: null },
    );
    await t.prisma
      .$executeRaw`UPDATE candidate_onboarding SET answers = jsonb_set(answers, '{exam,exams}', ${JSON.stringify(full)}::jsonb)`;
    const over = await request('POST', '/me/exams', token, { examId: 'gb-sqe1' });
    expect(over.statusCode).toBe(422);
    expect(codeOf(over)).toBe('MY_EXAMS_LIMIT');
    expect(over.json<{ error: { meta: { limit: number } } }>().error.meta.limit).toBe(1000);
    const unknown = await request('POST', '/me/exams', token, { examId: 'nope' });
    expect(unknown.statusCode).toBe(404);
  });

  it('removes an exam; removing the main one promotes the next and clears exam days', async () => {
    const token = await onboarded('amara@example.com');
    await request('PUT', '/me/exams/gb-fficm-final/subjects', token, {
      subjects: ['Sepsis'],
      weakAreas: [],
    });
    const removed = await request('DELETE', '/me/exams/gb-final-frca', token);
    expect(removed.statusCode).toBe(200);
    expect(data<MyExam[]>(removed)).toEqual([
      expect.objectContaining({
        id: 'gb-fficm-final',
        isPrimary: true,
        examDays: [],
        subjects: ['Sepsis'],
      }),
    ]);
    const progress = data<{ answers: Record<string, unknown>; isFinished: boolean }>(
      await request('GET', '/onboarding', token),
    );
    expect(progress.isFinished).toBe(true);
    expect(progress.answers['exam-days']).toBeUndefined();
    expect(progress.answers.subjects).toEqual({ subjects: ['Sepsis'], weakAreas: [] });

    const last = await request('DELETE', '/me/exams/gb-fficm-final', token);
    expect(last.statusCode).toBe(409);
    expect(codeOf(last)).toBe('MY_EXAMS_LAST_EXAM');
    expect((await request('DELETE', '/me/exams/gb-plab-1', token)).statusCode).toBe(404);
  });

  it('saves subjects per exam, and saving onboarding’s one exam again keeps every exam', async () => {
    const token = await onboarded('amara@example.com');
    const main = await request('PUT', '/me/exams/gb-final-frca/subjects', token, {
      subjects: [' Physiology ', 'physiology'],
      weakAreas: ['Anatomy'],
    });
    expect(data<MyExam>(main)).toMatchObject({
      subjects: ['Physiology'],
      weakAreas: ['Anatomy'],
    });
    const second = await request('PUT', '/me/exams/gb-fficm-final/subjects', token, {
      subjects: ['Sepsis'],
      weakAreas: ['Ventilation'],
    });
    expect(data<MyExam>(second)).toMatchObject({
      subjects: ['Sepsis'],
      weakAreas: ['Ventilation'],
    });

    // Onboarding picks one exam: the exams after it are kept when the step is saved again.
    const two = await request('PUT', '/onboarding/steps/exam', token, {
      exams: [
        { examId: 'gb-final-frca', month: '2027-09' },
        { examId: 'gb-fficm-final', month: null },
      ],
    });
    expect(two.statusCode).toBe(400);
    await request('PUT', '/onboarding/steps/exam', token, {
      exams: [{ examId: 'gb-final-frca', month: '2027-09' }],
    });
    const exams = data<MyExam[]>(await request('GET', '/me/exams', token));
    expect(exams.map((exam) => exam.id)).toEqual(['gb-final-frca', 'gb-fficm-final']);
    expect(exams[0]).toMatchObject({ subjects: ['Physiology'], weakAreas: ['Anatomy'] });
    expect(exams[1]).toMatchObject({ subjects: ['Sepsis'], weakAreas: ['Ventilation'] });

    const invalid = await request('PUT', '/me/exams/gb-final-frca/subjects', token, {
      subjects: 'Physiology',
      weakAreas: [],
    });
    expect(invalid.statusCode).toBe(400);
  });

  it('gives a finished candidate an exam from another country once its request is resolved', async () => {
    const { token: first } = await candidate('bola@example.com');
    await request('POST', '/catalogue/exams/requests', first, { country: 'US', name: 'Step one' });
    await t.prisma.catalogueRequest.updateMany({
      data: { status: 'MATCHED', resultId: 'us-usmle-step-1', resultName: 'USMLE Step 1' },
    });
    // Amara's countries are GB only: once onboarding is finished any country is allowed.
    const token = await onboarded('amara@example.com');
    const asked = await request('POST', '/catalogue/exams/requests', token, {
      country: 'US',
      name: 'Step one',
    });
    expect(asked.statusCode).toBe(202);
    const exams = data<MyExam[]>(await request('GET', '/me/exams', token));
    expect(exams.map((e) => e.id)).toEqual(['gb-final-frca', 'gb-fficm-final', 'us-usmle-step-1']);
  });
});
