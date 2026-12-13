import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { createTestApp, DASHBOARD_ORIGIN, resetState, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const EXAM = 'gb-final-frca';
const MINUTE = 60_000;
const DAY = 86_400_000;

jest.setTimeout(90_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

interface Person {
  id: string;
  token: string;
}

interface Home {
  week: { startsAt: string; endsAt: string; timeZone: string };
  sessionsThisWeek: number;
  practiceMinutesThisWeek: number;
  profile: { completion: number; missing: string[] };
}

function call(method: 'GET' | 'PUT' | 'POST', path: string, token?: string, body?: object) {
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

async function home(person: Person): Promise<Home> {
  const response = await call('GET', '/home', person.token);
  expect(response.statusCode).toBe(200);
  return data<Home>(response);
}

/** A signed-in candidate with no onboarding answers yet. */
async function signedIn(firstName: string, lastName: string): Promise<Person> {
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
  return { id: user.id, token };
}

/** Answers the steps given (Welcome first), so completion and the time zone are known. */
async function answer(person: Person, steps: Record<string, object>): Promise<void> {
  expect((await call('PUT', '/onboarding/steps/welcome', person.token)).statusCode).toBe(200);
  for (const [step, body] of Object.entries(steps)) {
    expect((await call('PUT', `/onboarding/steps/${step}`, person.token, body)).statusCode).toBe(
      200,
    );
  }
}

const LOCATION = {
  countries: ['GB'],
  homeCountry: 'GB',
  regionId: 'london',
  timezone: 'Europe/London',
};
const EXAM_ANSWER = { exams: [{ examId: EXAM, month: '2027-09' }] };

type Status = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

/** A session between two candidates, written straight to the database at a given time. */
async function session(
  organiser: Person,
  invitee: Person,
  startsAt: Date,
  minutes: number,
  status: Status,
  inviteeSeat: { leftAt?: Date; noShowAt?: Date } = {},
): Promise<void> {
  await t.prisma.studySession.create({
    data: {
      organiserId: organiser.id,
      title: 'Pharmacology practice',
      subject: 'Pharmacology',
      examId: EXAM,
      status,
      startsAt,
      endsAt: new Date(startsAt.getTime() + minutes * MINUTE),
      minutes,
      participants: {
        create: [
          { userId: organiser.id, role: 'ORGANISER', response: 'ACCEPTED' },
          { userId: invitee.id, role: 'INVITEE', response: 'ACCEPTED', ...inviteeSeat },
        ],
      },
    },
  });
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

describe('Home (candidates)', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/home')).statusCode).toBe(401);
  });

  it('shows nothing yet for a candidate who hasn’t started onboarding', async () => {
    const amara = await signedIn('Amara', 'Okafor');
    const figures = await home(amara);
    expect(figures).toMatchObject({
      sessionsThisWeek: 0,
      practiceMinutesThisWeek: 0,
      profile: {
        completion: 0,
        missing: [
          'welcome',
          'location',
          'profession',
          'exam',
          'exam-days',
          'subjects',
          'study-style',
          'visibility',
          'photo',
        ],
      },
    });
    // Without a time zone the week runs in UTC, Monday to Monday.
    expect(figures.week.timeZone).toBe('UTC');
    const starts = new Date(figures.week.startsAt);
    expect(starts.getUTCDay()).toBe(1);
    expect(starts.getUTCHours()).toBe(0);
    expect(Date.parse(figures.week.endsAt) - starts.getTime()).toBe(7 * DAY);
  });

  it('says what is missing from the profile, as onboarding counts it', async () => {
    const amara = await signedIn('Amara', 'Okafor');
    await answer(amara, { location: LOCATION, exam: EXAM_ANSWER });
    expect((await call('POST', '/onboarding/steps/profession/skip', amara.token)).statusCode).toBe(
      200,
    );

    const figures = await home(amara);
    const progress = data<{ completion: number }>(await call('GET', '/onboarding', amara.token));
    expect(figures.profile).toEqual({
      completion: progress.completion,
      missing: ['profession', 'exam-days', 'subjects', 'study-style', 'visibility', 'photo'],
    });
    expect(figures.profile.completion).toBe(40);
    expect(figures.week.timeZone).toBe('Europe/London');
  });

  it('counts this week’s booked sessions and the minutes practised', async () => {
    const amara = await signedIn('Amara', 'Okafor');
    const chidi = await signedIn('Chidi', 'Obi');
    await answer(amara, { location: LOCATION, exam: EXAM_ANSWER });
    await answer(chidi, { location: LOCATION, exam: EXAM_ANSWER });
    const { week } = await home(amara);
    const weekStart = new Date(week.startsAt);
    const weekEnd = new Date(week.endsAt);
    const now = Date.now();
    const hasRoom = now - weekStart.getTime() >= 30 * MINUTE;

    // Practised: finished, at the start of the week (5 minutes, so there's always room).
    await session(amara, chidi, weekStart, 5, 'COMPLETED');
    // Booked later this week: a session, but no practice yet.
    const later = new Date(Math.min(now + 2 * MINUTE, weekEnd.getTime() - 10 * MINUTE));
    await session(chidi, amara, later, 5, 'CONFIRMED');
    // Not counted: cancelled, a no-show session, last week and next week.
    await session(amara, chidi, weekStart, 5, 'CANCELLED');
    await session(amara, chidi, weekStart, 5, 'NO_SHOW');
    await session(amara, chidi, new Date(weekStart.getTime() - DAY), 60, 'COMPLETED');
    await session(amara, chidi, new Date(weekEnd.getTime() + MINUTE), 60, 'CONFIRMED');
    // Amara left this one: not hers any more.
    await session(chidi, amara, weekStart, 5, 'COMPLETED', { leftAt: new Date(now) });
    // Marked as not joining: booked, but no practice.
    await session(chidi, amara, weekStart, 5, 'COMPLETED', { noShowAt: new Date(now) });

    const figures = await home(amara);
    expect(figures.sessionsThisWeek).toBe(3);
    if (hasRoom) expect(figures.practiceMinutesThisWeek).toBe(5);

    // Chidi was in every session: no one marked him absent, and he left none.
    const chidiFigures = await home(chidi);
    expect(chidiFigures.sessionsThisWeek).toBe(4);
    if (hasRoom) expect(chidiFigures.practiceMinutesThisWeek).toBe(15);
  });
});
