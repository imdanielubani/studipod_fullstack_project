import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HomeApi, HomeSummary } from '@/features/dashboard/api';
import {
  LiveGroupsCard,
  LivePartnersCard,
  LiveProfileCard,
  LiveWelcomeBand,
} from '@/features/dashboard/components/live-home';
import type { GroupsApi, GroupSummary } from '@/features/groups/api';
import {
  PARTNERS_ERROR_CODES,
  type CandidateCard,
  type PartnersApi,
  type PartnersOverview,
} from '@/features/matching/api';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

const homeApi = { summary: vi.fn<HomeApi['summary']>() };
const partnersApi = {
  overview: vi.fn<PartnersApi['overview']>(),
  discover: vi.fn<PartnersApi['discover']>(),
  sendRequest: vi.fn<PartnersApi['sendRequest']>(),
  suggestableTimes: vi.fn<PartnersApi['suggestableTimes']>(),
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

const notifySuccess = vi.fn();
const notifyInfo = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    info: (content: unknown) => notifyInfo(content),
    error: (content: unknown) => notifyError(content),
    dismiss: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/home',
}));

function renderLive(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const SUMMARY: HomeSummary = {
  week: {
    startsAt: '2026-12-07T00:00:00.000Z',
    endsAt: '2026-12-14T00:00:00.000Z',
    timeZone: 'Europe/London',
  },
  sessionsThisWeek: 3,
  practiceMinutesThisWeek: 90,
  profile: { completion: 80, missing: ['subjects', 'photo'] },
};

const OVERVIEW = {
  myExams: [{ id: 'gb-final-frca', name: 'Final FRCA' }],
  rules: {
    pageSize: 12,
    sortOptions: ['best'],
    nearTimezoneHours: 3,
    noteMaxLength: 200,
    requestExpiryDays: 14,
  },
  allowance: { limit: 5, used: 1, resetsAt: '2026-12-14T00:00:00.000Z' },
} as unknown as PartnersOverview;

function card(id: string, name: string, changes: Partial<CandidateCard> = {}): CandidateCard {
  const [firstName = name] = name.split(' ');
  return {
    id,
    name,
    firstName,
    initials: 'XX',
    photoUrl: null,
    profession: 'Medical doctor',
    city: 'Leeds',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    localTime: '16:45',
    match: 91,
    rating: 'excellent',
    isOnline: false,
    lastSeenAt: null,
    presenceVisible: true,
    sessions: 2,
    joinedAt: '2026-10-01T00:00:00.000Z',
    examId: 'gb-final-frca',
    examName: 'Final FRCA',
    matchKind: 'exact',
    theirExamId: 'gb-final-frca',
    theirExamName: 'Final FRCA',
    categoryName: null,
    sharedExams: [],
    sharedCount: 1,
    reasons: [{ kind: 'check', text: 'Same exam: Final FRCA' }],
    relation: 'none',
    ...changes,
  };
}

function group(id: string, name: string, changes: Partial<GroupSummary> = {}): GroupSummary {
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
    createdAt: '2026-12-01T10:00:00.000Z',
    ...changes,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  homeApi.summary.mockResolvedValue(SUMMARY);
  messagesApi.unread.mockResolvedValue(4);
  partnersApi.overview.mockResolvedValue(OVERVIEW);
  partnersApi.suggestableTimes.mockResolvedValue({
    timezone: 'Europe/London',
    items: [
      {
        date: '2026-12-15',
        slot: 'evening',
        start: '18:00',
        end: '21:00',
        startsAt: '2026-12-15T18:00:00.000Z',
        endsAt: '2026-12-15T21:00:00.000Z',
        bothFree: true,
      },
    ],
  });
  partnersApi.discover.mockResolvedValue({
    total: 3,
    facets: null,
    items: [
      card('u-1', 'Ifeoma Nwosu'),
      card('u-2', 'Tom Walker', { relation: 'requested' }),
      card('u-3', 'Hannah Lewis', { relation: 'connected' }),
    ],
  });
  groupsApi.discover.mockResolvedValue({
    items: [group('g-1', 'Pharmacology nightly'), group('g-2', 'Physics', { isFull: true })],
    total: 2,
    page: 1,
    pageSize: 20,
  });
});

const BAND = {
  firstName: 'Daniel',
  now: new Date(2026, 11, 10, 15, 0),
  exam: { kind: 'month' as const, name: 'Final FRCA', month: '2027-09' },
  session: null,
  isNewCandidate: false,
  canBook: true,
};

describe('Home with the API', () => {
  it('shows this week from Home and unread conversations from Messages', async () => {
    renderLive(<LiveWelcomeBand {...BAND} upcomingCount={2} />);
    const tiles = within(screen.getByRole('list', { name: 'This week at a glance' }));
    expect(await tiles.findByText('1.5 h')).toBeTruthy();
    expect(tiles.getByText('3')).toBeTruthy();
    expect(tiles.getByText('Booked this week')).toBeTruthy();
    expect(tiles.getByText('4')).toBeTruthy();
    expect(tiles.getByText('Waiting in Messages')).toBeTruthy();
    expect(screen.getByText('Final FRCA · Sep 2027')).toBeTruthy();
  });

  it('keeps a failed figure inside its tile with Try again', async () => {
    // The hook tries once more before giving up.
    homeApi.summary
      .mockRejectedValueOnce(new Error('down'))
      .mockRejectedValueOnce(new Error('down'));
    renderLive(<LiveWelcomeBand {...BAND} upcomingCount={0} />);
    const retries = await screen.findAllByRole('button', { name: 'Try again' }, { timeout: 4000 });
    expect(retries).toHaveLength(2);
    fireEvent.click(retries[0]!);
    expect(await screen.findByText('1.5 h')).toBeTruthy();
    expect(homeApi.summary).toHaveBeenCalledTimes(3);
  });

  it('recommends Discover’s best matches with their reasons', async () => {
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    expect(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Request sent to Tom Walker' })).toBeTruthy();
    expect(screen.queryByText('Hannah Lewis')).toBeNull();
    expect(screen.getAllByText('Same exam: Final FRCA').length).toBeGreaterThan(0);
    // The same unfiltered list Discover opens with, asked for suggestions: people at or
    // above the admin minimum score first, a few more than shown so three are always left.
    expect(partnersApi.discover).toHaveBeenCalledWith(
      expect.objectContaining({
        examId: null,
        matchSchedule: false,
        timezone: 'any',
        language: null,
        country: null,
        q: '',
        sort: 'best',
        limit: 12,
        recommended: true,
      }),
    );
  });

  it('names the exam each suggestion matched on in the request', async () => {
    partnersApi.discover.mockResolvedValue({
      total: 1,
      facets: null,
      items: [card('u-4', 'Priya Sharma', { examId: 'gb-primary-frca', examName: 'Primary FRCA' })],
    });
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Priya Sharma' }));
    const dialog = screen.getByRole('dialog', { name: 'Connect with Priya Sharma' });
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toContain(
      'Primary FRCA',
    );
  });

  it('shows no suggestions and doesn’t ask Discover without any exam', async () => {
    partnersApi.overview.mockResolvedValue({ ...OVERVIEW, myExams: [] });
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    await waitFor(() => expect(partnersApi.overview).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /^Connect with/ })).toBeNull();
    expect(partnersApi.discover).not.toHaveBeenCalled();
  });

  it('sends a real request with the message', async () => {
    partnersApi.sendRequest.mockResolvedValue({
      id: 'r-1',
      createdAt: '2026-12-10T15:00:00.000Z',
      expiresAt: '2026-12-24T15:00:00.000Z',
      candidate: card('u-1', 'Ifeoma Nwosu'),
      suggestedTimes: [],
    });
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' }));
    const dialog = screen.getByRole('dialog', { name: 'Connect with Ifeoma Nwosu' });
    const message = within(dialog).getByRole('textbox', { name: /Message/ });
    expect(message.getAttribute('maxlength')).toBe('200');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(partnersApi.sendRequest).toHaveBeenCalledWith({
      recipientId: 'u-1',
      examId: 'gb-final-frca',
      note: 'Hi Ifeoma, I’m preparing for Final FRCA too. Would you like to practise together?',
    });
  });

  it('sends the times picked in Suggest times with the request', async () => {
    partnersApi.sendRequest.mockResolvedValue({
      id: 'r-2',
      createdAt: '2026-12-10T15:00:00.000Z',
      expiresAt: '2026-12-24T15:00:00.000Z',
      candidate: card('u-1', 'Ifeoma Nwosu'),
      suggestedTimes: [],
    });
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' }));
    const dialog = screen.getByRole('dialog', { name: 'Connect with Ifeoma Nwosu' });
    const time = await within(dialog).findByRole('checkbox', { name: /You’re both free/ });
    fireEvent.click(time);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(partnersApi.sendRequest).toHaveBeenCalled());
    expect(partnersApi.suggestableTimes).toHaveBeenCalledWith('u-1');
    expect(partnersApi.sendRequest.mock.calls[0]?.[0].suggestedTimes).toEqual([
      { date: '2026-12-15', slot: 'evening', start: '18:00', end: '21:00' },
    ]);
  });

  it('explains a request that wasn’t sent, and keeps Connect', async () => {
    partnersApi.sendRequest.mockRejectedValue(
      new ApiError({ status: 409, code: PARTNERS_ERROR_CODES.cooldown, message: 'Not yet' }),
    );
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(notifyInfo).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'You can’t ask Ifeoma Nwosu again yet' }),
      ),
    );
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Connect with Ifeoma Nwosu' })).toBeTruthy();
  });

  it('opens the weekly limit instead of the popup once requests run out', async () => {
    partnersApi.overview.mockResolvedValue({
      ...OVERVIEW,
      allowance: { limit: 5, used: 5, resetsAt: '2026-12-14T00:00:00.000Z' },
    });
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' }));
    expect(screen.queryByRole('dialog', { name: 'Connect with Ifeoma Nwosu' })).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows an error with Try again when suggestions fail', async () => {
    partnersApi.discover
      .mockRejectedValueOnce(new Error('down'))
      .mockRejectedValueOnce(new Error('down'));
    renderLive(<LivePartnersCard examName="Final FRCA" />);
    const alert = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(alert.textContent).toContain('We couldn’t load partner suggestions');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' })).toBeTruthy();
  });

  it('lists open groups and joins one through Groups', async () => {
    groupsApi.join.mockResolvedValue({} as never);
    renderLive(<LiveGroupsCard isNewCandidate={false} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Join Pharmacology nightly' }));
    expect(await screen.findByRole('link', { name: 'Open Pharmacology nightly' })).toBeTruthy();
    expect(groupsApi.join).toHaveBeenCalledWith('g-1');
    expect(groupsApi.discover).toHaveBeenCalledWith({ includeJoined: true });
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'You joined Pharmacology nightly' }),
    );
    // A full group offers no Join.
    expect(screen.queryByRole('button', { name: 'Join Physics' })).toBeNull();
    expect(screen.getByText('Physics is full')).toBeTruthy();
  });

  it('says why a group couldn’t be joined', async () => {
    groupsApi.join.mockRejectedValue(
      new ApiError({ status: 409, code: 'groups.full', message: 'Full' }),
    );
    renderLive(<LiveGroupsCard isNewCandidate={false} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Join Pharmacology nightly' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ description: 'This group is full.' }),
      ),
    );
    expect(screen.getByRole('button', { name: 'Join Pharmacology nightly' })).toBeTruthy();
  });

  it('keeps groups they are in listed with Open, invite-only ones too', async () => {
    groupsApi.discover.mockResolvedValue({
      items: [
        group('g-3', 'Viva circle', { myRole: 'member', visibility: 'inviteOnly' }),
        group('g-4', 'My FRCA group', { myRole: 'owner' }),
        group('g-1', 'Pharmacology nightly'),
      ],
      total: 3,
      page: 1,
      pageSize: 20,
    });
    renderLive(<LiveGroupsCard isNewCandidate={false} />);
    const open = await screen.findByRole('link', { name: 'Open Viva circle' });
    expect(open.getAttribute('href')).toContain('g-3');
    // Already theirs: Open shows from the start without taking focus.
    expect(document.activeElement).not.toBe(open);
    expect(screen.getByRole('link', { name: 'Open My FRCA group' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join Viva circle' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Join Pharmacology nightly' })).toBeTruthy();
  });

  it('shows the empty state when no group is open for the exam yet', async () => {
    groupsApi.discover.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    renderLive(<LiveGroupsCard isNewCandidate={false} />);
    expect(await screen.findByText('No study groups yet')).toBeTruthy();
  });

  it('links to the first thing missing from the profile', async () => {
    renderLive(<LiveProfileCard />);
    expect(await screen.findByText('Profile 80% complete')).toBeTruthy();
    expect(screen.getByText('2 things left to reach 100%.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add your subjects' }).getAttribute('href')).toBe(
      '/onboarding/subjects?from=setup',
    );
  });

  it('opens the photo upload when only the photo is missing', async () => {
    homeApi.summary.mockResolvedValue({
      ...SUMMARY,
      profile: { completion: 90, missing: ['photo'] },
    });
    renderLive(<LiveProfileCard />);
    expect(await screen.findByText('Add a profile photo to reach 100%.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add photo' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('says so when the profile is complete', async () => {
    homeApi.summary.mockResolvedValue({ ...SUMMARY, profile: { completion: 100, missing: [] } });
    renderLive(<LiveProfileCard />);
    expect(await screen.findByText('Your profile is complete.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
