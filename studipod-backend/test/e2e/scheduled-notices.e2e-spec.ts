import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { NotificationSettingsStore } from '../../src/modules/notifications/notification-settings.store';
import { ScheduledNoticesService } from '../../src/modules/notifications/scheduled-notices.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

// Scheduled reminders and digests against the database: who qualifies, the words the
// candidate sees, and that a second run never sends the same notice again.

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const EXAM = 'gb-scheduled-test-exam';

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;
let service: ScheduledNoticesService;

interface NotificationView {
  type: string;
  title: string;
  body: string;
  href: string;
}

const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;

async function candidate(
  name: string,
  options: {
    createdAt?: Date;
    finishedAt?: Date | null;
    answers?: object;
    verified?: boolean;
  } = {},
): Promise<{ id: string; token: string }> {
  const user = await t.prisma.user.create({
    data: {
      email: `${name}@example.com`,
      firstName: `${name.charAt(0).toUpperCase()}${name.slice(1)}`,
      lastName: 'Okafor',
      emailVerifiedAt: options.verified === false ? null : new Date('2029-01-01T00:00:00Z'),
      ...(options.createdAt ? { createdAt: options.createdAt } : {}),
      ...(options.finishedAt ? { onboardingCompletedAt: options.finishedAt } : {}),
    },
  });
  if (options.answers || options.finishedAt) {
    await t.prisma.candidateOnboarding.create({
      data: {
        userId: user.id,
        answers: (options.answers ?? {}) as never,
        completedSteps: ['welcome', 'location'],
        answeredSteps: ['welcome', 'location'],
        finishedAt: options.finishedAt ?? null,
      },
    });
  }
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, token };
}

async function inbox(token: string): Promise<NotificationView[]> {
  const response = await t.app.inject({
    method: 'GET',
    url: `${API}/notifications`,
    headers: { origin: WEBAPP_ORIGIN, authorization: `Bearer ${token}` },
  });
  return data<{ items: NotificationView[] }>(response).items;
}

const answers = (month: string | null, extra: object = {}) => ({
  location: { countries: ['GB'], homeCountry: 'GB', regionId: 'x', timezone: 'Europe/London' },
  exam: { exams: [{ examId: EXAM, month }] },
  ...extra,
});

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
  service = t.app.get(ScheduledNoticesService, { strict: false });
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  await t.prisma.reminderRule.deleteMany({ where: { key: { in: ['setup', 'digests'] } } });
  t.app.get(NotificationSettingsStore, { strict: false }).invalidate();
  await t.prisma.catalogueExam.create({
    data: {
      id: EXAM,
      name: 'Scheduled Test Exam',
      countryCode: 'GB',
      createdAt: new Date('2029-01-01'),
    },
  });
});

describe('Finish setting up', () => {
  it('reminds someone who signed up a day ago, once, linking to where they left off', async () => {
    const now = new Date('2030-01-02T10:00:00Z');
    const amara = await candidate('amara', { createdAt: new Date(now.getTime() - 25 * HOUR) });
    await candidate('bola', { createdAt: new Date(now.getTime() - 2 * HOUR) });

    expect((await service.runHourly(now)).finishSetup).toBe(1);
    expect((await service.runHourly(new Date(now.getTime() + HOUR))).finishSetup).toBe(0);
    const [notice, ...rest] = await inbox(amara.token);
    expect(rest).toHaveLength(0);
    expect(notice).toMatchObject({
      type: 'account.finish-setup',
      title: 'Finish setting up StudiPod',
      href: '/onboarding/welcome',
    });
    expect(notice?.body).toContain('Amara');
    expect(
      await t.prisma.scheduledNotice.count({ where: { userId: amara.id, occasion: 'first' } }),
    ).toBe(1);
  });
});

describe('Exam countdown', () => {
  it('counts down 30 days to the exam month in the morning, once', async () => {
    const now = new Date('2030-01-02T10:00:00Z'); // 30 days before 1 February
    const chi = await candidate('chi', {
      finishedAt: new Date('2029-12-01T10:00:00Z'),
      answers: answers('2030-02', { 'exam-days': { days: [{ date: '2030-01-10' }] } }),
    });
    expect((await service.runHourly(now)).examCountdown).toBe(1);
    expect((await service.runHourly(now)).examCountdown).toBe(0);
    const notices = await inbox(chi.token);
    expect(notices.find((n) => n.type === 'exam.countdown')).toMatchObject({
      title: '30 days until February 2030',
      body: 'Scheduled Test Exam is in February 2030. Plan your study sessions with your partners now.',
      href: `/my-exams/${EXAM}`,
    });
  });
});

describe('Availability nudge', () => {
  it('nudges someone with no study days two days after finishing onboarding', async () => {
    const now = new Date('2030-01-02T10:00:00Z');
    const dayo = await candidate('dayo', {
      finishedAt: new Date(now.getTime() - 2 * DAY - HOUR),
      answers: answers(null),
    });
    expect((await service.runHourly(now)).availabilityNudge).toBe(1);
    const [notice] = await inbox(dayo.token);
    expect(notice).toMatchObject({ type: 'account.availability-nudge', href: '/availability' });
  });
});

describe('New people on your exam', () => {
  it('tells existing candidates about new people Find partners can show them', async () => {
    const now = new Date('2030-01-02T10:00:00Z');
    const ada = await candidate('ada', {
      finishedAt: new Date('2029-12-01T10:00:00Z'),
      answers: answers(null, { 'exam-days': { days: [{ date: '2030-01-10' }] } }),
    });
    await candidate('emeka', { finishedAt: new Date(now.getTime() - DAY), answers: answers(null) });
    await candidate('funmi', {
      finishedAt: new Date(now.getTime() - DAY),
      answers: answers(null, { visibility: { visibility: 'invite-only' } }),
    });
    expect((await service.runHourly(now)).newPeople).toBeGreaterThanOrEqual(1);
    const notice = (await inbox(ada.token)).find((n) => n.type === 'partner.new-on-exam');
    expect(notice).toMatchObject({
      title: 'New people preparing for Scheduled Test Exam',
      body: '1 new person started preparing for Scheduled Test Exam. Say hello in Find partners.',
      href: '/partners',
    });
    // Within the week: nothing more.
    expect((await service.runHourly(new Date(now.getTime() + DAY))).newPeople).toBe(0);
  });
});

describe('Weekly summary', () => {
  it('sums up the week on Monday morning, and skips people with nothing new', async () => {
    const monday = new Date('2030-01-07T09:30:00Z');
    const gozie = await candidate('gozie', {
      finishedAt: new Date('2029-12-01T10:00:00Z'),
      answers: answers(null),
    });
    const quiet = await candidate('halima', {
      finishedAt: new Date('2029-12-01T10:00:00Z'),
      answers: answers(null),
    });
    const other = await candidate('ife', {
      finishedAt: new Date('2029-12-01T10:00:00Z'),
      answers: answers(null),
    });
    const [userAId, userBId] = [gozie.id, other.id].sort();
    await t.prisma.partnership.create({
      data: {
        userAId: userAId ?? '',
        userBId: userBId ?? '',
        createdAt: new Date(monday.getTime() - DAY),
      },
    });
    await service.runHourly(monday);
    const summary = (await inbox(gozie.token)).find((n) => n.type === 'account.weekly-summary');
    expect(summary).toMatchObject({
      title: 'Your week on StudiPod',
      body: '0 sessions this week and 1 new partner.',
      href: '/home',
    });
    expect((await inbox(quiet.token)).some((n) => n.type === 'account.weekly-summary')).toBe(false);
  });
});

describe('New in the Exam directory', () => {
  it('tells candidates in the exam’s country once, and claims the exam', async () => {
    const now = new Date('2030-01-02T08:00:00Z');
    const jide = await candidate('jide', {
      finishedAt: new Date('2029-12-01T10:00:00Z'),
      answers: answers(null),
    });
    await t.prisma.catalogueExam.create({
      data: {
        id: 'gb-brand-new',
        name: 'Brand New Exam',
        countryCode: 'GB',
        createdAt: new Date(now.getTime() - DAY),
      },
    });
    expect((await service.runDaily(now)).newExams).toBe(1);
    expect((await service.runDaily(now)).newExams).toBe(0);
    const notice = (await inbox(jide.token)).find((n) => n.type === 'exam.new-in-directory');
    expect(notice).toMatchObject({
      title: 'New in the Exam directory',
      body: 'Just added for your country: Brand New Exam. See who’s preparing.',
      href: '/exams/gb-brand-new',
    });
    const exam = await t.prisma.catalogueExam.findUniqueOrThrow({ where: { id: 'gb-brand-new' } });
    expect(exam.directoryNotifiedAt).toEqual(now);
  });
});
