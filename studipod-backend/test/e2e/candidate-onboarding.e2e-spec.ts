import type { LightMyRequestResponse } from 'fastify';
import sharp from 'sharp';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { MatchingSettingsService } from '../../src/modules/matching/matching-settings.service';
import { createTestApp, resetState, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };

let t: TestApp;
let sessions: CandidateSessionService;

interface Progress {
  currentStep: string;
  completedSteps: string[];
  summaries: Record<string, string>;
  completion: number;
  answers: Record<string, unknown>;
  isFinished: boolean;
  hasPhoto: boolean;
  photoUrl: string | null;
}
interface Match {
  id: string;
  sharedExams: { id: string; name: string; primary: boolean }[];
  sharedCount: number;
  displayName: string;
  profession: string;
  city: string;
  availability: string;
  matchPercent: number;
}

const LOCATION = {
  countries: ['gb'],
  homeCountry: 'GB',
  regionId: 'london',
  timezone: 'Europe/London',
};
const EXAM = { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] };

function request(
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  path: string,
  token?: string,
  body?: Record<string, unknown> | Buffer,
  headers: Record<string, string> = {},
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    ...(body === undefined ? {} : { payload: body }),
  });
}

const progressOf = (response: LightMyRequestResponse): Progress =>
  response.json<{ data: Progress }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: { code: string; meta?: Record<string, unknown>; details?: { field: string }[] };
  }>().error;

async function candidate(email: string, firstName = 'Amara', lastName = 'Okafor'): Promise<string> {
  const user = await t.prisma.user.create({
    data: { email, firstName, lastName, emailVerifiedAt: new Date() },
  });
  const issued = await sessions.start(user, CONTEXT, { persistent: true });
  return issued.view.accessToken;
}

/** Location, exam and finish: the shortest path through onboarding. */
async function finishWith(token: string, overrides: Record<string, Record<string, unknown>> = {}) {
  await request('PUT', '/onboarding/steps/location', token, overrides.location ?? LOCATION);
  await request('PUT', '/onboarding/steps/exam', token, overrides.exam ?? EXAM);
  for (const [step, answer] of Object.entries(overrides)) {
    if (step !== 'location' && step !== 'exam') {
      await request('PUT', `/onboarding/steps/${step}`, token, answer);
    }
  }
  return request('POST', '/onboarding/finish', token);
}

function multipartPhoto(data: Buffer, type: string): { body: Buffer; contentType: string } {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  return {
    body: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="me"\r\nContent-Type: ${type}\r\n\r\n`,
      ),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
});

describe('onboarding progress', () => {
  it('needs a candidate access token', async () => {
    expect((await request('GET', '/onboarding')).statusCode).toBe(401);
  });

  it('starts empty, then saves each step with summaries and completion', async () => {
    const token = await candidate('amara@example.com');
    const empty = progressOf(await request('GET', '/onboarding', token));
    expect(empty).toMatchObject({
      currentStep: 'welcome',
      completedSteps: [],
      completion: 0,
      isFinished: false,
      hasPhoto: false,
    });

    expect(progressOf(await request('PUT', '/onboarding/steps/welcome', token))).toMatchObject({
      currentStep: 'location',
      completion: 10,
    });
    const located = progressOf(await request('PUT', '/onboarding/steps/location', token, LOCATION));
    expect(located.summaries.location).toBe('United Kingdom · London');
    expect(located.answers.location).toEqual({ ...LOCATION, countries: ['GB'] });
    expect(located.completion).toBe(25);

    await request('PUT', '/onboarding/steps/profession', token, {
      professionId: 'medical-doctor',
      educationLevelId: 'postgraduate',
    });
    const exam = progressOf(await request('PUT', '/onboarding/steps/exam', token, EXAM));
    expect(exam.summaries).toMatchObject({
      profession: 'Medical doctor · Postgraduate',
      exam: 'Final FRCA · Sep 2027',
    });

    const subjects = progressOf(
      await request('PUT', '/onboarding/steps/subjects', token, {
        subjects: [' Pharmacology ', 'pharmacology', 'Physiology'],
        weakAreas: ['Pharmacology'],
      }),
    );
    expect(subjects.answers.subjects).toEqual({
      subjects: ['Pharmacology', 'Physiology'],
      weakAreas: ['Pharmacology'],
    });
    expect(subjects.summaries.subjects).toBe('2 subjects · 1 hardest');

    const style = progressOf(
      await request('PUT', '/onboarding/steps/study-style', token, {
        languages: ['en', 'yo'],
        sessionMinutes: 60,
        partnerLevel: 'similar',
      }),
    );
    expect(style.summaries['study-style']).toBe('English · 60 min');

    const days = progressOf(
      await request('PUT', '/onboarding/steps/exam-days', token, {
        days: [
          { date: '2027-09-16', slot: 'evening', start: '18:00', end: '21:00' },
          { date: '2027-09-15', slot: 'morning', start: '09:00', end: '12:00' },
        ],
      }),
    );
    expect((days.answers['exam-days'] as { days: { date: string }[] }).days[0]?.date).toBe(
      '2027-09-15',
    );
    expect(days.summaries['exam-days']).toBe('15–16 Sep 2027');

    const visible = progressOf(
      await request('PUT', '/onboarding/steps/visibility', token, {
        visibility: 'same-exam',
        showProfession: true,
        showEducationLevel: true,
        showExamDate: false,
      }),
    );
    expect(visible.summaries.visibility).toBe('Final FRCA candidates');
    expect(visible.completion).toBe(90);
    expect(visible.completedSteps).toHaveLength(8);
  });

  it('refuses answers that are not in the catalogue or do not fit together', async () => {
    const token = await candidate('amara@example.com');
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    await request('PUT', '/onboarding/steps/exam', token, EXAM);
    const cases: [string, Record<string, unknown>, string][] = [
      ['location', { ...LOCATION, regionId: 'nowhere' }, 'regionId'],
      ['location', { ...LOCATION, timezone: 'Asia/Tokyo' }, 'timezone'],
      ['location', { ...LOCATION, countries: ['GB', 'XX'] }, 'countries'],
      ['location', { ...LOCATION, homeCountry: 'US' }, 'homeCountry'],
      ['profession', { professionId: 'astronaut', educationLevelId: null }, 'professionId'],
      ['exam', { exams: [{ examId: 'gb-nope', month: null }] }, 'exams.examId'],
      ['exam', { exams: [] }, 'exams'],
      ['study-style', { languages: ['xx'], sessionMinutes: 60, partnerLevel: 'any' }, 'languages'],
      [
        'exam-days',
        { days: [{ date: '2027-09-15', slot: 'morning', start: '13:00', end: '14:00' }] },
        'days.start',
      ],
      [
        'exam-days',
        { days: [{ date: '2027-02-30', slot: 'morning', start: '09:00', end: '10:00' }] },
        'days.date',
      ],
    ];
    for (const [step, answer, field] of cases) {
      const response = await request('PUT', `/onboarding/steps/${step}`, token, answer);
      expect({
        step,
        status: response.statusCode,
        field: errorOf(response).details?.[0]?.field,
      }).toEqual({ step, status: 422, field });
    }
    // Onboarding picks one exam; more are added in My exams.
    const twoExams = await request('PUT', '/onboarding/steps/exam', token, {
      exams: [
        { examId: 'gb-final-frca', month: null },
        { examId: 'gb-primary-frca', month: null },
      ],
    });
    expect(twoExams.statusCode).toBe(400);
    expect(errorOf(twoExams).details?.[0]?.field).toBe('exams');
    for (const sessionMinutes of [4, 181, 62.5]) {
      const malformed = await request('PUT', '/onboarding/steps/study-style', token, {
        languages: ['en'],
        sessionMinutes,
        partnerLevel: 'any',
      });
      expect(malformed.statusCode).toBe(400);
    }
    const custom = progressOf(
      await request('PUT', '/onboarding/steps/study-style', token, {
        languages: ['en'],
        sessionMinutes: 75,
        partnerLevel: 'any',
      }),
    );
    expect(custom.answers['study-style']).toMatchObject({ sessionMinutes: 75 });
    expect(custom.summaries['study-style']).toBe('English · 75 min');
  });

  it('only accepts exams for the candidate’s countries, or a requested exam', async () => {
    const token = await candidate('amara@example.com');
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    const elsewhere = await request('PUT', '/onboarding/steps/exam', token, {
      exams: [{ examId: 'us-usmle-step-1', month: null }],
    });
    expect(errorOf(elsewhere).details?.[0]).toMatchObject({ issue: 'notInYourCountries' });

    const requested = progressOf(
      await request('PUT', '/onboarding/steps/exam', token, {
        exams: [],
        requestedExams: ['MRCEM Primary'],
      }),
    );
    expect(requested.summaries.exam).toBe('Requested: MRCEM Primary');
  });

  it('skips optional steps (without completion) but never the required ones', async () => {
    const token = await candidate('amara@example.com');
    const required = await request('POST', '/onboarding/steps/location/skip', token);
    expect(required.statusCode).toBe(422);
    expect((await request('POST', '/onboarding/steps/nope/skip', token)).statusCode).toBe(404);

    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    await request('PUT', '/onboarding/steps/exam', token, EXAM);
    await request('PUT', '/onboarding/steps/profession', token, {
      professionId: 'medical-doctor',
      educationLevelId: null,
    });
    const skipped = progressOf(await request('POST', '/onboarding/steps/profession/skip', token));
    expect(skipped.completedSteps).toContain('profession');
    expect(skipped.answers.profession).toBeUndefined();
    expect(skipped.completion).toBe(30);
  });

  it('keeps later steps closed until Where you are and Your exam are answered', async () => {
    const token = await candidate('amara@example.com');
    const subjects = { subjects: ['Pharmacology'], weakAreas: [] };

    const early = await request('PUT', '/onboarding/steps/subjects', token, subjects);
    expect(early.statusCode).toBe(422);
    expect(errorOf(early)).toMatchObject({
      code: 'ONBOARDING_INCOMPLETE',
      meta: { missingSteps: ['location', 'exam'] },
    });
    const earlySkip = await request('POST', '/onboarding/steps/profession/skip', token);
    expect(errorOf(earlySkip)).toMatchObject({ meta: { missingSteps: ['location'] } });

    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    expect(
      (
        await request('PUT', '/onboarding/steps/profession', token, {
          professionId: 'medical-doctor',
          educationLevelId: null,
        })
      ).statusCode,
    ).toBe(200);
    const beforeExam = await request('PUT', '/onboarding/steps/subjects', token, subjects);
    expect(errorOf(beforeExam)).toMatchObject({ meta: { missingSteps: ['exam'] } });

    await request('PUT', '/onboarding/steps/exam', token, EXAM);
    const saved = progressOf(await request('PUT', '/onboarding/steps/subjects', token, subjects));
    expect(saved.answers.subjects).toEqual(subjects);
  });

  it('puts Exam days straight after Your exam', async () => {
    const token = await candidate('amara@example.com');
    await request('PUT', '/onboarding/steps/welcome', token);
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    await request('POST', '/onboarding/steps/profession/skip', token);
    const progress = progressOf(await request('PUT', '/onboarding/steps/exam', token, EXAM));
    expect(progress.currentStep).toBe('exam-days');
  });

  it('keeps both answers when two steps are saved at the same moment', async () => {
    const token = await candidate('amara@example.com');
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    await request('PUT', '/onboarding/steps/exam', token, EXAM);
    await Promise.all([
      request('PUT', '/onboarding/steps/study-style', token, {
        languages: ['en'],
        sessionMinutes: 60,
        partnerLevel: 'any',
      }),
      request('PUT', '/onboarding/steps/subjects', token, { subjects: ['A'], weakAreas: [] }),
      request('PUT', '/onboarding/steps/profession', token, {
        professionId: null,
        educationLevelId: 'doctorate',
      }),
    ]);
    const progress = progressOf(await request('GET', '/onboarding', token));
    expect(Object.keys(progress.answers).sort()).toEqual([
      'exam',
      'location',
      'profession',
      'study-style',
      'subjects',
    ]);
  });
});

describe('Settings › Privacy & visibility', () => {
  const STEP = {
    visibility: 'same-exam',
    showProfession: true,
    showEducationLevel: true,
    showExamDate: true,
  };
  type Visibility = Record<string, unknown>;
  const visibilityOf = (progress: Progress) => progress.answers.visibility as Visibility;

  it('saves every choice after onboarding and shows them on reload', async () => {
    const token = await candidate('amara@example.com');
    expect((await finishWith(token)).statusCode).toBe(200);

    const saved = await request('PUT', '/onboarding/steps/visibility', token, {
      visibility: 'invite-only',
      showProfession: false,
      showEducationLevel: false,
      showExamDate: false,
      showAvailability: false,
      useActivity: false,
    });
    expect(saved.statusCode).toBe(200);
    const reloaded = progressOf(await request('GET', '/onboarding', token));
    expect(visibilityOf(reloaded)).toEqual({
      visibility: 'invite-only',
      showProfession: false,
      showEducationLevel: false,
      showExamDate: false,
      showAvailability: false,
      useActivity: false,
    });
    expect(reloaded.isFinished).toBe(true);
    expect(reloaded.summaries.visibility).toBe('Only people I invite');
  });

  it('keeps the Settings-only choices when the onboarding step is saved again', async () => {
    const token = await candidate('amara@example.com');
    await finishWith(token);
    await request('PUT', '/onboarding/steps/visibility', token, {
      ...STEP,
      showAvailability: false,
      useActivity: false,
    });
    const again = progressOf(
      await request('PUT', '/onboarding/steps/visibility', token, {
        ...STEP,
        visibility: 'everyone',
      }),
    );
    expect(visibilityOf(again)).toMatchObject({
      visibility: 'everyone',
      showAvailability: false,
      useActivity: false,
    });
  });

  it('reads both new choices as on for answers saved without them', async () => {
    const token = await candidate('amara@example.com');
    await finishWith(token);
    const progress = progressOf(await request('PUT', '/onboarding/steps/visibility', token, STEP));
    expect(visibilityOf(progress)).toMatchObject({ showAvailability: true, useActivity: true });
  });

  it('refuses choices that are not true or false', async () => {
    const token = await candidate('amara@example.com');
    await finishWith(token);
    const response = await request('PUT', '/onboarding/steps/visibility', token, {
      ...STEP,
      showAvailability: 'no',
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    expect(errorOf(response).details?.map((detail) => detail.field)).toContain('showAvailability');
  });
});

describe('Settings › Profile (About you, session length, partner level)', () => {
  const PROFESSION = { professionId: 'medical-doctor', educationLevelId: 'postgraduate' };
  const professionOf = (progress: Progress) =>
    progress.answers.profession as Record<string, unknown>;

  it('saves About you with the profession, cleaned, and keeps it when the step leaves it out', async () => {
    const token = await candidate('amara@example.com');
    await finishWith(token);
    const saved = await request('PUT', '/onboarding/steps/profession', token, {
      ...PROFESSION,
      about: '  Happy to be the examiner.\r\n\r\n\r\nPharmacology mocks on Tuesdays.  ',
    });
    expect(saved.statusCode).toBe(200);
    expect(professionOf(progressOf(saved))).toEqual({
      ...PROFESSION,
      about: 'Happy to be the examiner.\n\nPharmacology mocks on Tuesdays.',
    });

    // The onboarding step sends only the two IDs: the text stays.
    const again = await request('PUT', '/onboarding/steps/profession', token, PROFESSION);
    expect(professionOf(progressOf(again)).about).toBe(
      'Happy to be the examiner.\n\nPharmacology mocks on Tuesdays.',
    );

    const cleared = await request('PUT', '/onboarding/steps/profession', token, {
      ...PROFESSION,
      about: null,
    });
    expect(professionOf(progressOf(cleared))).toEqual(PROFESSION);
  });

  it('refuses HTML and text over 300 characters', async () => {
    const token = await candidate('amara@example.com');
    await finishWith(token);
    for (const about of ['<b>Hi</b>', 'Tom &amp; Jerry', 'a'.repeat(301), 42]) {
      const response = await request('PUT', '/onboarding/steps/profession', token, {
        ...PROFESSION,
        about,
      });
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
      expect(errorOf(response).details?.map((detail) => detail.field)).toContain('about');
    }
    // Plain text with the characters on their own is fine.
    const fine = await request('PUT', '/onboarding/steps/profession', token, {
      ...PROFESSION,
      about: 'I <3 physiology & Q&A, 5 > 3',
    });
    expect(fine.statusCode).toBe(200);
  });

  it('saves session length and partner level with the study style, within 5 to 180 minutes', async () => {
    const token = await candidate('amara@example.com');
    await finishWith(token);
    const saved = await request('PUT', '/onboarding/steps/study-style', token, {
      languages: ['en'],
      sessionMinutes: 75,
      partnerLevel: 'any',
    });
    expect(saved.statusCode).toBe(200);
    expect(progressOf(saved).answers['study-style']).toEqual({
      languages: ['en'],
      sessionMinutes: 75,
      partnerLevel: 'any',
    });
    for (const body of [
      { languages: ['en'], sessionMinutes: 181, partnerLevel: 'any' },
      { languages: ['en'], sessionMinutes: 4, partnerLevel: 'any' },
      { languages: ['en'], sessionMinutes: 60, partnerLevel: 'expert' },
    ]) {
      expect((await request('PUT', '/onboarding/steps/study-style', token, body)).statusCode).toBe(
        400,
      );
    }
  });
});

describe('finish and start again', () => {
  it('needs location and exam, then marks the account onboarded', async () => {
    const token = await candidate('amara@example.com');
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    const early = await request('POST', '/onboarding/finish', token);
    expect(early.statusCode).toBe(422);
    expect(errorOf(early)).toMatchObject({
      code: 'ONBOARDING_INCOMPLETE',
      meta: { missingSteps: ['exam'] },
    });

    const done = await finishWith(token);
    expect(done.statusCode).toBe(200);
    const body = done.json<{ data: { progress: Progress; matches: Match[] } }>().data;
    expect(body.progress.isFinished).toBe(true);
    expect(body.matches).toEqual([]);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { email: 'amara@example.com' } });
    expect(user.onboardingCompletedAt).toBeInstanceOf(Date);

    const restarted = progressOf(await request('POST', '/onboarding/restart', token));
    expect(restarted).toMatchObject({ completedSteps: [], answers: {}, isFinished: false });
    const after = await t.prisma.user.findUniqueOrThrow({ where: { email: 'amara@example.com' } });
    expect(after.onboardingCompletedAt).toBeNull();
  });

  it('suggests finished candidates sharing the exam, best match first, never invite-only ones', async () => {
    const days = {
      days: [
        { date: '2027-09-14', slot: 'evening', start: '18:00', end: '21:00' },
        { date: '2027-09-16', slot: 'evening', start: '18:00', end: '21:00' },
      ],
    };
    const chidi = await candidate('chidi@example.com', 'Chidi', 'Obi');
    await finishWith(chidi, {
      profession: { professionId: 'medical-doctor', educationLevelId: null },
      'exam-days': days,
      'study-style': { languages: ['en'], sessionMinutes: 60, partnerLevel: 'any' },
      location: {
        countries: ['GB'],
        homeCountry: 'GB',
        regionId: 'north-west',
        timezone: 'Europe/London',
      },
    });
    const sarah = await candidate('sarah@example.com', 'Sarah', 'King');
    await finishWith(sarah, { exam: { exams: [{ examId: 'gb-final-frca', month: null }] } });
    const unverified = await candidate('unverified@example.com', 'Fake', 'Name');
    await t.prisma.user.update({
      where: { email: 'unverified@example.com' },
      data: { emailVerifiedAt: null },
    });
    await finishWith(unverified);
    const hidden = await candidate('hidden@example.com', 'Hidden', 'Person');
    await finishWith(hidden, {
      visibility: {
        visibility: 'invite-only',
        showProfession: true,
        showEducationLevel: true,
        showExamDate: true,
      },
    });
    const other = await candidate('other@example.com', 'Other', 'Exam');
    await finishWith(other, { exam: { exams: [{ examId: 'gb-primary-frca', month: null }] } });

    const amara = await candidate('amara@example.com');
    const done = await finishWith(amara, {
      'exam-days': {
        days: [{ date: '2027-09-14', slot: 'morning', start: '09:00', end: '12:00' }],
      },
      'study-style': { languages: ['en'], sessionMinutes: 45, partnerLevel: 'similar' },
    });
    const { matches } = done.json<{ data: { matches: Match[] } }>().data;
    // Scored like Find partners: Sarah has no exam days yet (neutral), while Chidi's are
    // evenings and Amara's a morning (none in common).
    expect(matches.map((match) => match.displayName)).toEqual(['Sarah King', 'Chidi Obi']);
    // Sarah shares Amara's primary exam without the month (exam factor 90): 65.
    expect(matches[0]?.matchPercent).toBe(65);
    expect(matches[0]).toMatchObject({
      sharedExams: [{ id: 'gb-final-frca', name: 'Final FRCA', primary: true }],
      sharedCount: 1,
    });
    expect(matches[1]).toMatchObject({
      profession: 'Medical doctor',
      city: 'North West',
      availability: 'free Tue & Thu evenings',
      matchPercent: 55,
    });
  });

  it('fills suggestions with the best of the rest when few reach the minimum score', async () => {
    // Chidi (55) is under a minimum of 59 but still suggested, after Sarah (65), like Home's
    // Recommended partners. Profession never counts: Sarah has none, Chidi's is a lawyer.
    await t.prisma.matchingSettings.upsert({
      where: { id: 1 },
      create: { id: 1, rules: { minimumScore: 59 } },
      update: { rules: { minimumScore: 59 } },
    });
    t.app.get(MatchingSettingsService).invalidate();
    const chidi = await candidate('chidi@example.com', 'Chidi', 'Obi');
    await finishWith(chidi, {
      profession: { professionId: 'lawyer', educationLevelId: 'doctorate' },
      'exam-days': {
        days: [
          { date: '2027-09-14', slot: 'evening', start: '18:00', end: '21:00' },
          { date: '2027-09-16', slot: 'evening', start: '18:00', end: '21:00' },
        ],
      },
    });
    const sarah = await candidate('sarah@example.com', 'Sarah', 'King');
    await finishWith(sarah, { exam: { exams: [{ examId: 'gb-final-frca', month: null }] } });

    const amara = await candidate('amara@example.com');
    const done = await finishWith(amara, {
      profession: { professionId: 'medical-doctor', educationLevelId: 'postgraduate' },
      'exam-days': {
        days: [{ date: '2027-09-14', slot: 'morning', start: '09:00', end: '12:00' }],
      },
    });
    const { matches } = done.json<{ data: { matches: Match[] } }>().data;
    expect(matches.map((match) => [match.displayName, match.matchPercent])).toEqual([
      ['Sarah King', 65],
      ['Chidi Obi', 55],
    ]);
    await t.prisma.matchingSettings.delete({ where: { id: 1 } });
    t.app.get(MatchingSettingsService).invalidate();
  });
});

describe('Home intro', () => {
  it('needs a candidate access token', async () => {
    expect((await request('POST', '/onboarding/home-intro/seen')).statusCode).toBe(401);
  });

  it('is remembered on the account, keeps the first time and survives Start again', async () => {
    const token = await candidate('amara@example.com');
    const before = await t.prisma.user.findUniqueOrThrow({ where: { email: 'amara@example.com' } });
    expect(before.homeIntroSeenAt).toBeNull();

    expect((await request('POST', '/onboarding/home-intro/seen', token)).statusCode).toBe(204);
    const seen = await t.prisma.user.findUniqueOrThrow({ where: { email: 'amara@example.com' } });
    expect(seen.homeIntroSeenAt).toBeInstanceOf(Date);

    expect((await request('POST', '/onboarding/home-intro/seen', token)).statusCode).toBe(204);
    await request('POST', '/onboarding/restart', token);
    const after = await t.prisma.user.findUniqueOrThrow({ where: { email: 'amara@example.com' } });
    expect(after.homeIntroSeenAt).toEqual(seen.homeIntroSeenAt);

    // A new session (another device) sees the flag on the account.
    const issued = await sessions.start(after, CONTEXT, { persistent: true });
    expect(issued.view.candidate.homeIntroSeen).toBe(true);
  });
});

describe('finish safeguards', () => {
  it('re-checks the exam against the countries chosen last', async () => {
    const token = await candidate('amara@example.com');
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    await request('PUT', '/onboarding/steps/exam', token, EXAM);
    await request('PUT', '/onboarding/steps/location', token, {
      countries: ['NG'],
      homeCountry: 'NG',
      regionId: 'lagos',
      timezone: 'Africa/Lagos',
    });
    const response = await request('POST', '/onboarding/finish', token);
    expect(response.statusCode).toBe(422);
    expect(errorOf(response).details?.[0]).toMatchObject({ issue: 'notInYourCountries' });
  });

  it('checks only the onboarding exam against the countries, keeping exams added in My exams', async () => {
    const token = await candidate('amara@example.com');
    expect((await finishWith(token)).statusCode).toBe(200);
    // My exams lists every country: a US exam after the British onboarding exam.
    expect(
      (await request('POST', '/me/exams', token, { examId: 'us-usmle-step-1' })).statusCode,
    ).toBe(200);

    // Going through Where you are and Your exam again, then finishing, keeps it.
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    const resaved = await request('PUT', '/onboarding/steps/exam', token, EXAM);
    expect(resaved.statusCode).toBe(200);
    const finished = await request('POST', '/onboarding/finish', token);
    expect(finished.statusCode).toBe(200);
    const exams = (
      progressOf(await request('GET', '/onboarding', token)).answers.exam as {
        exams: { examId: string }[];
      }
    ).exams.map((choice) => choice.examId);
    expect(exams).toEqual(['gb-final-frca', 'us-usmle-step-1']);
  });

  it('never leaves a finished account without answers when Start again runs at the same time', async () => {
    const token = await candidate('amara@example.com');
    await request('PUT', '/onboarding/steps/location', token, LOCATION);
    await request('PUT', '/onboarding/steps/exam', token, EXAM);
    await Promise.all([
      request('POST', '/onboarding/finish', token),
      request('POST', '/onboarding/restart', token),
    ]);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { email: 'amara@example.com' } });
    const onboarding = await t.prisma.candidateOnboarding.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const answers = onboarding.answers as Record<string, unknown>;
    if (user.onboardingCompletedAt) {
      expect(answers.location).toBeDefined();
      expect(onboarding.finishedAt).not.toBeNull();
    } else {
      expect(onboarding.finishedAt).toBeNull();
    }
  });
});

describe('profile photo', () => {
  it('stores a processed photo and adds it to completion', async () => {
    const token = await candidate('amara@example.com');
    const png = await sharp({
      create: { width: 300, height: 200, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .png()
      .toBuffer();
    const { body, contentType } = multipartPhoto(png, 'image/png');
    const response = await request('PUT', '/onboarding/photo', token, body, {
      'content-type': contentType,
    });
    expect(response.statusCode).toBe(200);
    expect(progressOf(response)).toMatchObject({ hasPhoto: true, completion: 10 });
    const [stored] = [...t.storage.objects.values()];
    expect(stored?.key).toMatch(/^candidates\/.+\/photo-.+\.webp$/);
    expect(progressOf(response).photoUrl).toBe(t.storage.publicUrl(stored?.key ?? ''));
    expect(await sharp(stored?.body).metadata()).toMatchObject({ width: 512, height: 512 });
  });

  it('refuses files that are not images, and tiny photos', async () => {
    const token = await candidate('amara@example.com');
    const text = multipartPhoto(Buffer.from('not an image'), 'image/png');
    const notImage = await request('PUT', '/onboarding/photo', token, text.body, {
      'content-type': text.contentType,
    });
    expect(notImage.statusCode).toBe(415);
    expect(errorOf(notImage).code).toBe('PHOTO_UNSUPPORTED_TYPE');

    const tiny = await sharp({
      create: { width: 40, height: 40, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .jpeg()
      .toBuffer();
    const small = multipartPhoto(tiny, 'image/jpeg');
    const response = await request('PUT', '/onboarding/photo', token, small.body, {
      'content-type': small.contentType,
    });
    expect(errorOf(response).code).toBe('PHOTO_TOO_SMALL');
    expect(t.storage.objects.size).toBe(0);
  });
});

describe('removing the profile photo (Settings › Profile photo)', () => {
  async function upload(token: string): Promise<LightMyRequestResponse> {
    const png = await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 9, g: 8, b: 7 } },
    })
      .png()
      .toBuffer();
    const { body, contentType } = multipartPhoto(png, 'image/png');
    return request('PUT', '/onboarding/photo', token, body, { 'content-type': contentType });
  }

  it('needs a candidate access token', async () => {
    expect((await request('DELETE', '/onboarding/photo')).statusCode).toBe(401);
  });

  it('replaces a photo (deleting the old one), then removes it and its completion', async () => {
    const token = await candidate('amara@example.com');
    const first = progressOf(await upload(token));
    const second = progressOf(await upload(token));
    expect(second.photoUrl).not.toBe(first.photoUrl);
    expect(t.storage.objects.size).toBe(1);

    const removed = await request('DELETE', '/onboarding/photo', token);
    expect(removed.statusCode).toBe(200);
    expect(progressOf(removed)).toMatchObject({ hasPhoto: false, photoUrl: null, completion: 0 });
    expect(t.storage.objects.size).toBe(0);
    const reloaded = progressOf(await request('GET', '/onboarding', token));
    expect(reloaded).toMatchObject({ hasPhoto: false, photoUrl: null });
  });

  it('changes nothing when there is no photo', async () => {
    const token = await candidate('amara@example.com');
    const response = await request('DELETE', '/onboarding/photo', token);
    expect(response.statusCode).toBe(200);
    expect(progressOf(response)).toMatchObject({ hasPhoto: false, photoUrl: null });
  });
});

describe('catalogue', () => {
  it('serves the lists without a token', async () => {
    const countries = await request('GET', '/catalogue/countries');
    expect(countries.json<{ data: unknown[] }>().data).toHaveLength(195);
    const regions = await request('GET', '/catalogue/countries/gb/regions');
    expect(
      regions
        .json<{ data: { kind: string; regions: { id: string }[] } }>()
        .data.regions.map((r) => r.id),
    ).toContain('london');
    expect((await request('GET', '/catalogue/countries/XX/regions')).statusCode).toBe(404);
    const exams = await request('GET', '/catalogue/exams?countries=gb,US');
    const countriesOfExams = new Set(
      exams.json<{ data: { country: string }[] }>().data.map((exam) => exam.country),
    );
    expect([...countriesOfExams].sort()).toEqual(['GB', 'US']);
    const doctors = await request('GET', '/catalogue/professions?query=doctor');
    expect(doctors.json<{ data: { id: string }[] }>().data.map((item) => item.id)).toContain(
      'medical-doctor',
    );

    const ids = (response: LightMyRequestResponse) =>
      response.json<{ data: { id: string }[] }>().data.map((item) => item.id);
    const categories = await request('GET', '/catalogue/profession-categories');
    expect(categories.json<{ data: { id: string; label: string }[] }>().data).toEqual([
      { id: 'health', label: 'Medical' },
      { id: 'tech', label: 'Tech' },
      { id: 'art', label: 'Art' },
      { id: 'law', label: 'Law' },
      { id: 'business-and-finance', label: 'Business & finance' },
      { id: 'engineering', label: 'Engineering' },
      { id: 'education', label: 'Education' },
    ]);
    expect(ids(await request('GET', '/catalogue/professions?category=tech'))).toEqual([
      'software-engineer',
      'data-analyst',
      'product-designer',
      'product-manager',
      'cyber-security-analyst',
      'it-support-specialist',
      'devops-engineer',
      'software-tester',
      'software-pm',
    ]);
    expect(ids(await request('GET', '/catalogue/professions?category=health'))).toEqual([
      'medical-doctor',
      'nurse-midwife',
      'pharmacist',
      'dentist',
      'physiotherapist',
      'paramedic',
      'radiographer',
      'resident',
      'medical-student',
    ]);
    expect(ids(await request('GET', '/catalogue/professions?category=tech&query=soft'))).toEqual([
      'software-engineer',
      'software-tester',
      'software-pm',
    ]);
    expect(ids(await request('GET', '/catalogue/professions?category=law&query=doctor'))).toEqual(
      [],
    );
    expect((await request('GET', '/catalogue/professions?category=nope')).statusCode).toBe(404);
    const doctor = await request('GET', '/catalogue/professions/medical-doctor');
    expect(doctor.json<{ data: unknown }>().data).toEqual({
      id: 'medical-doctor',
      label: 'Medical doctor',
      categoryId: 'health',
    });
    expect((await request('GET', '/catalogue/professions/nope')).statusCode).toBe(404);
    expect((await request('GET', '/catalogue/languages')).statusCode).toBe(200);
    expect((await request('GET', '/catalogue/education-levels')).statusCode).toBe(200);
  });

  it('stores requests for missing professions and exams', async () => {
    const token = await candidate('amara@example.com');
    expect(
      (await request('POST', '/catalogue/professions/requests', token, { name: ' Sonographer ' }))
        .statusCode,
    ).toBe(202);
    expect(
      (
        await request('POST', '/catalogue/exams/requests', token, {
          country: 'gb',
          name: 'MRCEM Primary',
        })
      ).statusCode,
    ).toBe(202);
    expect(
      (await request('POST', '/catalogue/exams/requests', token, { country: 'XX', name: 'A' }))
        .statusCode,
    ).toBe(422);
    expect(
      (await request('POST', '/catalogue/professions/requests', undefined, { name: 'A' }))
        .statusCode,
    ).toBe(401);
    expect(
      await t.prisma.catalogueRequest.findFirst({ where: { type: 'PROFESSION' } }),
    ).toMatchObject({
      name: 'Sonographer',
      askedCount: 1,
      status: 'PENDING',
    });
    expect(await t.prisma.catalogueRequest.findFirst({ where: { type: 'EXAM' } })).toMatchObject({
      name: 'MRCEM Primary',
      countryCode: 'GB',
      askedCount: 1,
    });
    // Asking again for the same thing (any case) counts the candidate once.
    await request('POST', '/catalogue/professions/requests', token, { name: 'SONOGRAPHER ' });
    expect(await t.prisma.catalogueRequest.count({ where: { type: 'PROFESSION' } })).toBe(1);
    expect(
      (await t.prisma.catalogueRequest.findFirst({ where: { type: 'PROFESSION' } }))?.askedCount,
    ).toBe(1);
  });
});
