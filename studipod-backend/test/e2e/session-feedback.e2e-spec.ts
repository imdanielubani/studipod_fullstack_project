import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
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
const VIEWER = 'katherine.johnson@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const EXAM = 'gb-final-frca';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

jest.setTimeout(90_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PUT';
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
  response.json<{ error: { code: string; details?: { field: string; issue: string }[] } }>().error;

interface Person {
  id: string;
  token: string;
}

interface FeedbackState {
  status: string;
  canGive: boolean;
  canEdit: boolean;
  closesAt: string | null;
  editableUntil: string | null;
  partners: { id: string; fullName: string }[];
  feedback: {
    rating: number;
    tags: string[];
    comment: string | null;
    studyAgain: boolean | null;
    reported: boolean;
  } | null;
  options: { tags: string[]; ratingMax: number };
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
    subjects: { subjects: ['Pharmacology'], weakAreas: ['Pharmacology'] },
    'study-style': { languages: ['en'], sessionMinutes: 60, partnerLevel: 'any' },
    'exam-days': { days: [{ date: '2027-09-14', slot: 'evening', start: '18:00', end: '21:00' }] },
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

/** A confirmed session between them that ended `endedAgoMs` ago (negative: still to come). */
async function session(organiser: Person, invitee: Person, endedAgoMs: number): Promise<string> {
  const created = await call('POST', '/sessions', organiser.token, {
    title: 'Pharmacology practice',
    examId: EXAM,
    subject: 'Pharmacology',
    kind: 'booked',
    visibility: 'private',
    startsAt: '2027-09-14T17:00:00.000Z',
    minutes: 60,
    inviteeIds: [invitee.id],
  });
  expect(created.statusCode).toBe(201);
  const id = data<{ id: string }>(created).id;
  expect((await call('POST', `/sessions/${id}/accept`, invitee.token)).statusCode).toBe(200);
  const endsAt = new Date(Date.now() - endedAgoMs);
  await t.prisma.studySession.update({
    where: { id },
    data: { startsAt: new Date(endsAt.getTime() - HOUR), endsAt },
  });
  return id;
}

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
  await seedAdministrator(t, {
    email: VIEWER,
    password: PASSWORD,
    firstName: 'Katherine',
    lastName: 'Johnson',
    roles: [role.key],
  });
  const challenge = await call('POST', '/admin/auth/sign-in', undefined, {
    email: VIEWER,
    password: PASSWORD,
  });
  const verified = await call('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(VIEWER),
  });
  return data<{ accessToken: string }>(verified).accessToken;
}

const GOOD = {
  rating: 4,
  tags: ['wellPrepared', 'goodQuestions'],
  comment: 'Really useful run through the doses.',
  studyAgain: true,
};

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

describe('Session feedback (candidates)', () => {
  it('needs a candidate access token and a session they are in', async () => {
    const id = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
    expect((await call('GET', `/sessions/${id}/feedback`)).statusCode).toBe(401);
    expect((await call('POST', `/sessions/${id}/feedback`, undefined, GOOD)).statusCode).toBe(401);
    const amara = await candidate('Amara', 'Okafor');
    const missing = await call('GET', `/sessions/${id}/feedback`, amara.token);
    expect(missing.statusCode).toBe(404);
    expect(errorOf(missing).code).toBe('sessions.not_found');
  });

  it('gives feedback once, privately, edits it, and shows it in Sessions history', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await session(amara, chidi, 20 * MINUTE);

    const open = data<FeedbackState>(await call('GET', `/sessions/${id}/feedback`, amara.token));
    expect(open).toMatchObject({ status: 'open', canGive: true, feedback: null });
    expect(open.partners).toEqual([
      expect.objectContaining({ id: chidi.id, fullName: 'Chidi Obi' }),
    ]);
    expect(open.options.tags).toHaveLength(10);

    const given = await call('POST', `/sessions/${id}/feedback`, amara.token, GOOD);
    expect(given.statusCode).toBe(201);
    expect(data<FeedbackState>(given)).toMatchObject({
      status: 'given',
      canEdit: true,
      feedback: { rating: 4, tags: ['wellPrepared', 'goodQuestions'], reported: false },
    });

    const again = await call('POST', `/sessions/${id}/feedback`, amara.token, GOOD);
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('feedback.already_given');

    const edited = await call('PUT', `/sessions/${id}/feedback`, amara.token, {
      rating: 5,
      tags: [],
      comment: null,
    });
    expect(edited.statusCode).toBe(200);
    expect(data<FeedbackState>(edited).feedback).toMatchObject({
      rating: 5,
      tags: [],
      comment: null,
      studyAgain: null,
    });

    // The partner never sees it, and still has their own to give.
    const theirs = data<FeedbackState>(await call('GET', `/sessions/${id}/feedback`, chidi.token));
    expect(theirs).toMatchObject({ status: 'open', feedback: null });
    expect(JSON.stringify(theirs)).not.toContain('doses');

    const history = data<{ history: { id: string; feedback: unknown }[] }>(
      await call('GET', '/sessions', amara.token),
    ).history;
    expect(history.find((item) => item.id === id)?.feedback).toMatchObject({
      status: 'given',
      rating: 5,
    });
    const chidiHistory = data<{ history: { id: string; feedback: unknown }[] }>(
      await call('GET', '/sessions', chidi.token),
    ).history;
    expect(chidiHistory.find((item) => item.id === id)?.feedback).toMatchObject({
      status: 'open',
      rating: null,
    });

    // 24 hours later it is locked.
    await t.prisma.sessionFeedback.updateMany({
      where: { sessionId: id, userId: amara.id },
      data: { createdAt: new Date(Date.now() - 25 * HOUR) },
    });
    const locked = await call('PUT', `/sessions/${id}/feedback`, amara.token, GOOD);
    expect(locked.statusCode).toBe(409);
    expect(errorOf(locked).code).toBe('feedback.edit_closed');
  });

  it('validates the body at the boundary', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await session(amara, chidi, 20 * MINUTE);
    const bad: [object, string][] = [
      [{ rating: 6 }, 'rating'],
      [{ rating: 0 }, 'rating'],
      [{ rating: 3.5 }, 'rating'],
      [{}, 'rating'],
      [{ rating: 4, tags: ['brilliant'] }, 'tags'],
      [{ rating: 4, tags: ['focused', 'focused'] }, 'tags'],
      [
        {
          rating: 4,
          tags: [
            'wellPrepared',
            'clearExplanations',
            'goodQuestions',
            'encouraging',
            'focused',
            'onTime',
          ],
        },
        'tags',
      ],
      [{ rating: 4, comment: 'Nice <b>work</b>' }, 'comment'],
      [{ rating: 4, comment: 'x'.repeat(1001) }, 'comment'],
      [{ rating: 4, studyAgain: 'yes' }, 'studyAgain'],
      [{ rating: 4, report: { userId: chidi.id, reason: 'rude' } }, 'report.reason'],
      [{ rating: 4, extra: true }, 'extra'],
    ];
    for (const [body, field] of bad) {
      const response = await call('POST', `/sessions/${id}/feedback`, amara.token, body);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).details?.map((d) => d.field)).toContain(field);
    }
    const stranger = await candidate('Ben', 'Adeyemi');
    const notInSession = await call('POST', `/sessions/${id}/feedback`, amara.token, {
      rating: 2,
      report: { userId: stranger.id, reason: 'spam' },
    });
    expect(notInSession.statusCode).toBe(400);
    expect(errorOf(notInSession).details?.[0]?.field).toBe('report.userId');
    // Plain "<" in text is fine.
    const ok = await call('POST', `/sessions/${id}/feedback`, amara.token, {
      rating: 4,
      comment: 'Scored < 50% on the first try, much better after.',
    });
    expect(ok.statusCode).toBe(201);
  });

  it('refuses sessions that have not finished, and closes after 7 days', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const upcoming = await session(amara, chidi, -2 * HOUR);
    const early = await call('POST', `/sessions/${upcoming}/feedback`, amara.token, GOOD);
    expect(early.statusCode).toBe(409);
    expect(errorOf(early).code).toBe('feedback.unavailable');
    expect(
      data<FeedbackState>(await call('GET', `/sessions/${upcoming}/feedback`, amara.token)).status,
    ).toBe('unavailable');

    const old = await session(amara, chidi, 8 * DAY);
    const late = await call('POST', `/sessions/${old}/feedback`, amara.token, GOOD);
    expect(late.statusCode).toBe(409);
    expect(errorOf(late).code).toBe('feedback.closed');
    expect(
      data<FeedbackState>(await call('GET', `/sessions/${old}/feedback`, amara.token)).status,
    ).toBe('closed');
    const missing = await call('PUT', `/sessions/${old}/feedback`, amara.token, GOOD);
    expect(missing.statusCode).toBe(404);
    expect(errorOf(missing).code).toBe('feedback.not_found');
  });

  it('files "Report a problem" into Moderation, once', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await session(amara, chidi, HOUR);
    const reported = await call('POST', `/sessions/${id}/feedback`, chidi.token, {
      rating: 1,
      report: { userId: amara.id, reason: 'harassment', details: 'Rude remarks all session.' },
    });
    expect(reported.statusCode).toBe(201);
    expect(data<FeedbackState>(reported).feedback?.reported).toBe(true);
    const reports = await t.prisma.userReport.findMany({ where: { reportedId: amara.id } });
    expect(reports).toEqual([
      expect.objectContaining({
        reporterId: chidi.id,
        reason: 'HARASSMENT',
        source: 'sessions',
        details: 'Rude remarks all session.',
      }),
    ]);
    expect(reports[0]?.caseId).not.toBeNull();
    const twice = await call('PUT', `/sessions/${id}/feedback`, chidi.token, {
      rating: 1,
      report: { userId: amara.id, reason: 'other' },
    });
    expect(twice.statusCode).toBe(409);
    expect(errorOf(twice).code).toBe('feedback.already_reported');
  });
});

describe('Session feedback (admin Bookings)', () => {
  it('shows feedback with comments on the session and the average on the user', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await session(amara, chidi, HOUR);
    expect((await call('POST', `/sessions/${id}/feedback`, chidi.token, GOOD)).statusCode).toBe(
      201,
    );
    const second = await session(amara, chidi, 2 * HOUR);
    const five = { rating: 5 };
    expect((await call('POST', `/sessions/${second}/feedback`, chidi.token, five)).statusCode).toBe(
      201,
    );
    const token = await viewer();

    const detail = await call('GET', `/admin/bookings/sessions/${id}`, token);
    expect(detail.statusCode).toBe(200);
    const [entry] = data<{ feedback: { author: { id: string; fullName: string } }[] }>(
      detail,
    ).feedback;
    expect(entry?.author).toMatchObject({ id: chidi.id, fullName: 'Chidi Obi' });
    expect(data<{ feedback: unknown[] }>(detail).feedback).toEqual([
      expect.objectContaining({
        rating: 4,
        comment: 'Really useful run through the doses.',
        studyAgain: true,
        reported: false,
      }),
    ]);

    const user = await call('GET', `/admin/users/${amara.id}/sessions`, token);
    expect(data<{ totals: Record<string, unknown> }>(user).totals).toMatchObject({
      feedbackReceived: 2,
      averageRating: 4.5,
      feedbackGiven: 0,
    });
  });
});

describe('Session feedback (OpenAPI)', () => {
  it('documents the three endpoints with their success and error statuses', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const path = document.paths['/api/v1/sessions/{id}/feedback'] as Record<
      'get' | 'post' | 'put',
      { responses: Record<string, unknown> }
    >;
    expect(Object.keys(path.get.responses)).toEqual(expect.arrayContaining(['200', '401', '404']));
    expect(Object.keys(path.post.responses)).toEqual(
      expect.arrayContaining(['201', '400', '401', '404', '409', '429']),
    );
    expect(Object.keys(path.put.responses)).toEqual(
      expect.arrayContaining(['200', '400', '404', '409']),
    );
  });
});
