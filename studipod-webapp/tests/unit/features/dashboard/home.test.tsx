import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { HomeApi } from '@/features/dashboard/api';
import { HomeDashboard } from '@/features/dashboard/components/home-dashboard';
import { PartnersCard } from '@/features/dashboard/components/partners-card';
import type { HomePartner } from '@/features/dashboard/lib/home-view';
import { nextSession } from '@/features/dashboard/lib/home-model';
import type { ExamsApi, MyExam } from '@/features/examinations/api';
import type { GroupsApi, GroupSummary } from '@/features/groups/api';
import type { PartnersApi, PartnersOverview } from '@/features/matching/api';
import {
  MY_FINAL_FRCA,
  seedSampleSessions,
  UPCOMING_SESSIONS,
} from '../../../support/fixtures/sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/home',
}));

// Home reads the Sessions store (seeded here; loading it is sessions-live's job) and its
// cards' own APIs, answered by these fakes.
vi.mock('@/features/sessions/components/sessions-sync', () => ({ SessionsSync: () => null }));
const homeApi = { summary: vi.fn<HomeApi['summary']>() };
const examsApi = { listMyExams: vi.fn<ExamsApi['listMyExams']>() };
const partnersApi = {
  overview: vi.fn<PartnersApi['overview']>(),
  discover: vi.fn<PartnersApi['discover']>(),
};
const groupsApi = {
  discover: vi.fn<GroupsApi['discover']>(),
  join: vi.fn<GroupsApi['join']>(),
};
const messagesApi = { unread: vi.fn<() => Promise<number>>() };
vi.mock('@/features/dashboard/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadHomeApi: () => Promise.resolve(homeApi),
}));
vi.mock('@/features/examinations/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadExamsApi: () => Promise.resolve(examsApi),
}));
vi.mock('@/features/matching/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadPartnersApi: () => Promise.resolve(partnersApi),
}));
vi.mock('@/features/groups/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadGroupsApi: () => Promise.resolve(groupsApi),
}));
vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadMessagesApi: () => Promise.resolve(messagesApi),
}));

const FINAL_FRCA = { ...MY_FINAL_FRCA, examDays: ['2027-09-15'] } as MyExam;

function group(id: string, name: string): GroupSummary {
  return {
    id,
    name,
    initials: 'GG',
    description: null,
    exam: { id: 'gb-final-frca', name: 'Final FRCA' },
    visibility: 'open',
    status: 'active',
    memberCount: 12,
    memberLimit: 50,
    isFull: false,
    myRole: null,
    conversationId: null,
    createdAt: '2026-11-01T10:00:00.000Z',
  };
}

const GROUPS = [
  group('pn', 'Pharmacology nightly'),
  group('lep', 'London exam practice'),
  group('pcm', 'Physics & clinical measurement'),
  group('soe', 'SOE drills'),
];

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (ui: ReactNode) => (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
  return render(wrap(<HomeDashboard />));
}

/** A test-only suggestion: Home's sample has none (only real people are suggested). */
const PARTNER: HomePartner = {
  id: 'u-ada',
  name: 'Ada Obi',
  firstName: 'Ada',
  initials: 'AO',
  tone: 'green',
  photoUrl: null,
  profession: 'Medical doctor',
  city: 'Leeds',
  examId: 'gb-final-frca',
  examName: 'Final FRCA',
  matchKind: 'exact',
  theirExamName: 'Final FRCA',
  categoryName: 'Anaesthetics',
  match: 91,
  reasons: ['Same exam: Final FRCA'],
  isRequested: false,
};

function renderCard(partner: HomePartner = PARTNER) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <PartnersCard
        state={{ status: 'ready', partners: [partner] }}
        examName="Final FRCA"
        onSend={() => Promise.resolve('sent' as const)}
      />
    </NextIntlClientProvider>,
  );
}

function signIn(emailVerified = true) {
  useSessionStore.setState({
    session: {
      accessToken: 't',
      accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      candidate: {
        id: 'c1',
        email: 'daniel@example.com',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  });
}

beforeEach(() => {
  // Thu 26 Nov 2026, 16:45 on the device, as in the design.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date(2026, 10, 26, 16, 45));
  useSessionsStore.getState().reset();
  seedSampleSessions();
  notifySuccess.mockClear();
  signIn();
  homeApi.summary.mockReset().mockResolvedValue({
    week: {
      startsAt: '2026-11-23T00:00:00.000Z',
      endsAt: '2026-11-30T00:00:00.000Z',
      timeZone: 'Europe/London',
    },
    sessionsThisWeek: 1,
    practiceMinutesThisWeek: 60,
    profile: { completion: 90, missing: ['photo'] },
  });
  examsApi.listMyExams.mockReset().mockResolvedValue([FINAL_FRCA]);
  partnersApi.overview.mockReset().mockResolvedValue({
    myExams: [{ id: 'gb-final-frca', name: 'Final FRCA' }],
    rules: {
      pageSize: 12,
      sortOptions: ['best'],
      nearTimezoneHours: 3,
      noteMaxLength: 200,
      requestExpiryDays: 14,
    },
    allowance: { limit: 5, used: 1, resetsAt: '2026-11-30T00:00:00.000Z' },
  } as unknown as PartnersOverview);
  partnersApi.discover.mockReset().mockResolvedValue({ total: 0, facets: null, items: [] });
  groupsApi.discover
    .mockReset()
    .mockResolvedValue({ items: GROUPS, total: GROUPS.length, page: 1, pageSize: 20 });
  groupsApi.join.mockReset();
  messagesApi.unread.mockReset().mockResolvedValue(2);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('next session', () => {
  const at = (hour: number, minute: number) =>
    nextSession(UPCOMING_SESSIONS, new Date(2026, 10, 26, hour, minute));

  it('keeps Join locked until 10 minutes before, then counts down', () => {
    expect(at(18, 49)?.timing).toMatchObject({ day: 'today', join: 'waiting', minutesToStart: 11 });
    expect(at(18, 52)?.timing).toMatchObject({ join: 'open', minutesToStart: 8 });
    expect(at(19, 20)?.timing).toMatchObject({ day: 'today', join: 'open', minutesToStart: 0 });
  });

  it('moves on to the next booked session once today’s has ended', () => {
    // Rahul's Sat 28 Nov session is only proposed, so the next booked one is Tue 1 Dec.
    const next = at(20, 5);
    expect(next?.session.title).toBe('Exam practice');
    expect(next?.timing).toMatchObject({ day: 'later', date: 'Tue 1 Dec' });
  });
});

describe('HomeDashboard', () => {
  it('greets the candidate and shows the week, the next session, partners and groups', async () => {
    renderHome();

    expect(screen.getByRole('heading', { level: 1, name: 'Good afternoon, Daniel' })).toBeTruthy();
    expect(await screen.findByText('Final FRCA · 15 Sep 2027 · 293 days to go')).toBeTruthy();
    const tiles = screen.getByRole('list', { name: 'This week at a glance' });
    expect(within(tiles).getByText('Next: today, 7:00 PM')).toBeTruthy();
    expect(within(tiles).getByText('Waiting in Messages')).toBeTruthy();
    expect(within(tiles).getByText('Booked this week')).toBeTruthy();
    expect(await within(tiles).findByText('1 h')).toBeTruthy();
    expect(await screen.findByText('Profile 90% complete')).toBeTruthy();

    const session = screen.getByRole('region', { name: 'Your next session' });
    expect(within(session).getByText('Today · 7:00 PM–8:00 PM · 60 min')).toBeTruthy();
    expect(within(session).getByText('Opens at 6:50 PM')).toBeTruthy();
    expect(within(session).getByRole('button', { name: /Join/ })).toHaveProperty('disabled', true);

    expect(screen.queryAllByRole('button', { name: /^Connect with/ })).toHaveLength(0);
    const groups = screen.getByRole('region', { name: 'Study groups' });
    expect(await within(groups).findAllByRole('listitem')).toHaveLength(4);
  });

  it('shows the same next session as Sessions and the Calendar, on the real date', () => {
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0));
    const [first] = UPCOMING_SESSIONS;
    if (!first) throw new Error('test session missing');
    useSessionsStore.setState({
      upcoming: [{ ...first, date: 'Sat 12 Dec', weekday: 'Sat', dayOfMonth: 12 }],
    });
    renderHome();
    const session = screen.getByRole('region', { name: 'Your next session' });
    expect(within(session).getByText('Pharmacology practice')).toBeTruthy();
    expect(within(session).getByText('Today · 7:00 PM–8:00 PM · 60 min')).toBeTruthy();
    expect(within(session).getByText('12')).toBeTruthy();
  });

  it('follows Sessions: a cancelled session leaves Home', () => {
    renderHome();
    act(() => useSessionsStore.getState().cancelSession('pharmacology-practice'));
    const session = screen.getByRole('region', { name: 'Your next session' });
    expect(within(session).getByText('Exam practice')).toBeTruthy();
    expect(within(session).getByText('Tue 1 Dec · 7:00 PM–8:00 PM · 60 min')).toBeTruthy();
    const tiles = screen.getByRole('list', { name: 'This week at a glance' });
    expect(within(tiles).getByText('Next: Tue 1 Dec, 7:00 PM')).toBeTruthy();
  });

  it('opens Join ten minutes before the start', () => {
    vi.setSystemTime(new Date(2026, 10, 26, 18, 52));
    renderHome();
    const session = screen.getByRole('region', { name: 'Your next session' });
    expect(within(session).getByRole('link', { name: /Join now/ })).toBeTruthy();
    expect(within(session).getByText('Starts in 8 min')).toBeTruthy();
  });

  it('sends a connection request from the popup and confirms it', async () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Connect with Ada Obi' }));

    const dialog = screen.getByRole('dialog', { name: 'Connect with Ada Obi' });
    const message = within(dialog).getByRole('textbox', { name: /Message/ });
    expect((message as HTMLTextAreaElement).value).toBe(
      'Hi Ada, I’m preparing for Final FRCA too. Would you like to practise together?',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    expect(await screen.findByRole('button', { name: 'Request sent to Ada Obi' })).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Connection request sent',
        description: 'We’ll let you know when Ada Obi replies.',
      }),
    );
  });

  it('marks a related exam match and words the request for both exams', () => {
    renderCard({
      ...PARTNER,
      matchKind: 'category',
      theirExamName: 'Primary FRCA',
      reasons: ['Preparing for a related exam: Primary FRCA (Anaesthetics)'],
    });
    expect(screen.getByText('Related exam')).toBeTruthy();
    expect(
      screen.getAllByText('Preparing for a related exam: Primary FRCA (Anaesthetics)').length,
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Connect with Ada Obi' }));
    const dialog = screen.getByRole('dialog', { name: 'Connect with Ada Obi' });
    expect(
      (within(dialog).getByRole('textbox', { name: /Message/ }) as HTMLTextAreaElement).value,
    ).toBe(
      'Hi Ada, I’m preparing for Final FRCA and you’re preparing for Primary FRCA. Would you like to practise together?',
    );
    expect(within(dialog).getByText('Medical doctor · Leeds · Primary FRCA')).toBeTruthy();
  });

  it('puts the cursor in the message with a mouse, but not on a touch screen', () => {
    const pointer = (isTouch: boolean) =>
      vi
        .spyOn(window, 'matchMedia')
        .mockImplementation(
          (query) => ({ matches: isTouch && /coarse|hover: none/.test(query) }) as MediaQueryList,
        );
    pointer(false);
    const { unmount } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Connect with Ada Obi' }));
    expect(document.activeElement?.tagName).toBe('TEXTAREA');
    unmount();

    pointer(true);
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Connect with Ada Obi' }));
    expect(document.activeElement?.tagName).not.toBe('TEXTAREA');
    expect(document.activeElement?.textContent).toBe('Connect with Ada Obi');
  });

  it('joins an open group, then offers to open it', async () => {
    groupsApi.join.mockResolvedValue({} as never);
    renderHome();
    expect(screen.queryByRole('button', { name: /^Request/ })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Join Pharmacology nightly' }));
    const open = await screen.findByRole('link', { name: 'Open Pharmacology nightly' });
    expect(open.getAttribute('href')).toBe('/groups/pn');
    expect(screen.getByRole('button', { name: 'Join London exam practice' })).toBeTruthy();
  });

  it('locks booking until the email is verified', () => {
    signIn(false);
    renderHome();
    const book = screen.getByRole('button', { name: 'Book a session' });
    expect(book).toHaveProperty('disabled', true);
    expect(book.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('welcomes a new candidate with empty tiles', async () => {
    useSessionsStore.setState({ upcoming: [], history: [], requests: [] });
    homeApi.summary.mockResolvedValue({
      week: {
        startsAt: '2026-11-23T00:00:00.000Z',
        endsAt: '2026-11-30T00:00:00.000Z',
        timeZone: 'Europe/London',
      },
      sessionsThisWeek: 0,
      practiceMinutesThisWeek: 0,
      profile: { completion: 100, missing: [] },
    });
    messagesApi.unread.mockResolvedValue(0);
    renderHome();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Welcome to StudiPod, Daniel' }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Your profile is ready. Find a partner to book your first practice session.',
      ),
    ).toBeTruthy();
    const tiles = within(screen.getByRole('list', { name: 'This week at a glance' }));
    expect(await tiles.findByText('None booked yet')).toBeTruthy();
    expect(await tiles.findByText('0 h')).toBeTruthy();
    expect(tiles.getByText('No practice yet')).toBeTruthy();
    expect(await tiles.findByText('All caught up')).toBeTruthy();
    expect(tiles.getByText('Nothing booked yet')).toBeTruthy();
    expect(screen.getByText('No sessions booked yet')).toBeTruthy();
    expect(screen.queryByText('Profile 90% complete')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^Connect with/ })).toHaveLength(0);
    const groups = screen.getByRole('region', { name: 'Study groups' });
    expect(await within(groups).findAllByRole('listitem')).toHaveLength(4);
  });

  it('shows empty partner and group cards when there is nothing to suggest yet', async () => {
    groupsApi.discover.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    renderHome();
    const partners = within(screen.getByRole('region', { name: 'Recommended partners' }));
    expect(await partners.findByText('No partner suggestions yet')).toBeTruthy();
    expect(
      await partners.findByText(
        'We’ll suggest partners as more candidates prepare for Final FRCA.',
      ),
    ).toBeTruthy();
    expect(partners.getByRole('link', { name: 'Browse partners' }).getAttribute('href')).toBe(
      '/partners',
    );
    expect(partners.queryByRole('link', { name: 'See all' })).toBeNull();
    const groups = within(screen.getByRole('region', { name: 'Study groups' }));
    expect(await groups.findByText('No study groups yet')).toBeTruthy();
    expect(groups.getByText('Groups for your exam will show up here.')).toBeTruthy();
    expect(groups.getByRole('link', { name: 'Browse groups' }).getAttribute('href')).toBe(
      '/groups',
    );
    expect(groups.queryByRole('list')).toBeNull();
  });

  it('keeps a sessions error inside its card and retries', () => {
    const retry = vi.fn(() => useSessionsStore.setState({ status: 'ready' }));
    useSessionsStore.setState({ status: 'error', retry });
    renderHome();
    expect(screen.getByRole('alert').textContent).toContain('We couldn’t load your sessions');
    expect(screen.queryAllByRole('button', { name: /^Connect with/ })).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Pharmacology practice')).toBeTruthy();
  });

  it('shows skeletons while loading', () => {
    useSessionsStore.setState({ status: 'loading' });
    renderHome();
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Loading your dashboard…')).toBeTruthy();
  });
});
