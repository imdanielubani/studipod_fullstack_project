import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as PartnersApiModule from '@/features/matching/api';
import {
  PARTNERS_ERROR_CODES,
  type DiscoverQuery,
  type PartnersApi,
  type PartnersOverview,
} from '@/features/matching/api/contract';
import { FindPartners } from '@/features/matching/components/find-partners';
import {
  activeFilterCount,
  countryOptions,
  defaultFilters,
  discoverQuery,
  gmtLabel,
  isAtStart,
  placeOptions,
  resetFilters,
} from '@/features/matching/lib/discover-filters';
import { parseTab, type PartnersTab } from '@/features/matching/lib/partners-routes';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

import {
  createMockPartnersApi,
  parsePreview,
  type PartnersPreview,
} from '../../../support/mocks/matching/mock-partners-api';
import { createFakePartnersApi } from './fixtures/fake-partners-api';
import type { FixtureState } from './fixtures/partner-people';

/** The state the test API answers with; each test sets it before rendering. */
let preview: FixtureState = 'default';
const partnersApi: { current: PartnersApi } = {
  current: createFakePartnersApi({ latencyMs: 0, preview: () => preview }),
};

vi.mock('@/features/matching/api', async (importOriginal) => {
  const actual = await importOriginal<typeof PartnersApiModule>();
  return { ...actual, loadPartnersApi: () => Promise.resolve(partnersApi.current) };
});

const messagesApi = { start: vi.fn() };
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

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/partners',
}));

function renderPage(state: FixtureState = 'default', tab: PartnersTab = 'discover') {
  preview = state;
  partnersApi.current = createFakePartnersApi({ latencyMs: 0, preview: () => preview });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        <FindPartners initialTab={tab} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const lastToast = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description: string } | undefined;

const findCards = () => screen.findByRole('list', { name: 'Candidates' });
/** The cards in Discover's list (each card has its own list of reasons inside). */
const cardsIn = (list: HTMLElement) => list.querySelectorAll(':scope > li');

/** Opens a menu in the filters and returns its choices (the label, without the count). */
async function optionsOf(scope: HTMLElement, field: RegExp): Promise<string[]> {
  fireEvent.click(within(scope).getByRole('button', { name: field }));
  const options = await screen.findAllByRole('option');
  return options.map((option) => option.querySelector('span')?.textContent ?? '');
}

/** Picks a choice in one of the filters' menus. */
async function choose(scope: HTMLElement, field: RegExp, label: string): Promise<void> {
  fireEvent.click(within(scope).getByRole('button', { name: field }));
  const options = await screen.findAllByRole('option');
  const option = options.find((entry) => entry.querySelector('span')?.textContent === label);
  if (!option) throw new Error(`No “${label}” in the menu`);
  fireEvent.click(option);
}

beforeEach(() => {
  notifySuccess.mockClear();
  notifyInfo.mockClear();
  notifyError.mockClear();
  push.mockClear();
});

describe('filters', () => {
  it('start with nothing filtered: all my exams and no filter counted', () => {
    const filters = defaultFilters();
    expect(filters).toEqual({
      exam: null,
      matchSchedule: false,
      timezone: 'any',
      language: null,
      country: null,
    });
    expect(activeFilterCount(filters)).toBe(0);
    // One chosen exam counts; "All my exams" doesn't.
    expect(activeFilterCount({ ...filters, exam: 'final-frca' })).toBe(1);
    expect(activeFilterCount({ ...filters, timezone: 'near', language: 'en', country: 'GB' })).toBe(
      3,
    );
  });

  it('ask for all my exams without an exam, and send My country as the country', () => {
    const all = discoverQuery(defaultFilters(), ' Leeds ', 'best', 6);
    expect(all).toMatchObject({
      examId: null,
      matchSchedule: false,
      timezone: 'any',
      country: null,
      q: 'Leeds',
      offset: 0,
      limit: 6,
    });
    const mine = discoverQuery(
      { ...defaultFilters(), exam: 'final-frca', country: 'GB' },
      '',
      'best',
      6,
    );
    expect(mine).toMatchObject({ examId: 'final-frca', country: 'GB' });
    expect(mine).not.toHaveProperty('onlyMyCountry');
  });

  it('reset to nothing filtered and are at the start only there, with nothing searched', () => {
    const start = defaultFilters();
    expect(resetFilters()).toEqual(start);
    expect(isAtStart(start)).toBe(true);
    expect(isAtStart({ ...start, language: 'en' })).toBe(false);
    expect(isAtStart({ ...start, country: 'GB' })).toBe(false);
    expect(isAtStart({ ...start, exam: 'final-frca' })).toBe(false);
    expect(isAtStart({ ...start, timezone: 'near' })).toBe(false);
    expect(isAtStart(start, 'Leeds')).toBe(false);
  });

  it('keep the chosen language in the menu even when nobody has it now', () => {
    const fallback = [
      { code: 'en', label: 'English' },
      { code: 'fr', label: 'French' },
    ];
    const facet = [{ code: 'en', label: 'English', count: 2 }];
    expect(placeOptions(facet, fallback, null)).toEqual(facet);
    expect(placeOptions(facet, fallback, 'fr')).toEqual([
      { code: 'en', label: 'English', count: 2 },
      { code: 'fr', label: 'French', count: 0 },
    ]);
    expect(placeOptions(null, fallback, 'fr')).toEqual(fallback);
  });

  it('offer My country first, even when nobody else on the exam is from there', () => {
    const withOptions = {
      homeCountry: 'GB',
      options: { languages: [], countries: [{ code: 'GB', label: 'UK' }] },
    } as Pick<PartnersOverview, 'homeCountry' | 'options'>;
    const facets = {
      languages: [],
      countries: [
        { code: 'IE', label: 'Ireland', count: 1 },
        { code: 'GB', label: 'UK', count: 3 },
      ],
    };
    expect(countryOptions(facets, withOptions, null)).toEqual({
      home: { code: 'GB', label: 'UK', count: 3 },
      others: [{ code: 'IE', label: 'Ireland', count: 1 }],
    });
    const irishOnly = { languages: [], countries: [facets.countries[0]!] };
    expect(countryOptions(irishOnly, withOptions, 'GB').home).toEqual({
      code: 'GB',
      label: 'UK',
      count: 0,
    });
    expect(countryOptions(facets, { ...withOptions, homeCountry: '' }, null).home).toBeNull();
  });

  it('show no GMT offset for someone without a timezone', () => {
    expect(gmtLabel(null)).toBe('');
    expect(gmtLabel(0)).toBe('GMT+0');
    expect(gmtLabel(-3)).toBe('GMT-3');
  });

  it('fall back to safe defaults for unknown URL values', () => {
    expect(parsePreview('nonsense')).toBe('default');
    expect(parsePreview(['limit'])).toBe('limit');
    expect(parsePreview('no-exams')).toBe('no-exams');
    // `empty` shows the mock as a new account sees it; the old no-partners state is gone.
    expect(parsePreview('no-partners')).toBe('default');
    expect(parsePreview('empty')).toBe('empty');
    expect(parseTab('requests')).toBe('requests');
    expect(parseTab(undefined)).toBe('discover');
  });
});

describe('the development mock', () => {
  const BASE: DiscoverQuery = {
    examId: null,
    matchSchedule: false,
    timezone: 'any',
    language: null,
    country: null,
    q: '',
    sort: 'best',
    offset: 0,
    limit: 50,
  };
  const mock = (state: PartnersPreview = 'default') =>
    createMockPartnersApi({ latencyMs: 0, preview: () => state });
  const namesOf = (page: { items: { name: string }[] }) => page.items.map((item) => item.name);

  it('lists believable people on my exams, best first, never a partner', async () => {
    const api = mock();
    const all = await api.discover(BASE);
    // Exact matches first, then people on a related exam who let everyone find them.
    // Tom shares both my exams; Ifeoma and Kwame my primary (Final FRCA); Hannah and Priya
    // my other exam; Amara and Grace are on related exams.
    expect(namesOf(all)).toEqual([
      'Tom Walker',
      'Ifeoma Nwosu',
      'Kwame Mensah',
      'Hannah Lewis',
      'Priya Sharma',
      'Amara Eze',
      'Grace Adeyemi',
    ]);
    const tom = all.items.find((item) => item.name === 'Tom Walker');
    expect(tom).toMatchObject({ examId: 'final-frca', sharedCount: 2 });
    expect(tom?.sharedExams.map((exam) => [exam.name, exam.primary])).toEqual([
      ['Final FRCA', true],
      ['Primary FRCA', false],
    ]);
    expect(tom?.reasons[0]?.text).toBe('Also preparing for Final FRCA and Primary FRCA');
    expect(all.items.every((item) => item.examName !== '')).toBe(true);
    // Chidi Obi is a partner: in My partners, never in Discover on any exam.
    expect((await api.listPartners()).map((partner) => partner.name)).toEqual(['Chidi Obi']);
    for (const examId of ['final-frca', 'primary-frca', null]) {
      expect(namesOf(await api.discover({ ...BASE, examId }))).not.toContain('Chidi Obi');
    }
    // Zainab Bello asked to connect: a request waiting, so never in Discover.
    expect((await api.overview()).counts).toEqual({ partners: 1, received: 1 });
    expect(namesOf(all)).not.toContain('Zainab Bello');
  });

  it('has a believable request waiting, with times that suit you both', async () => {
    const api = mock();
    const { received } = await api.listRequests();
    expect(received.map((request) => request.candidate.name)).toEqual(['Zainab Bello']);
    const times = received[0]?.suggestedTimes ?? [];
    expect(times.length).toBeGreaterThan(0);
    expect(times.length).toBeLessThanOrEqual(3);
    expect(times.every((time) => time.bothFree)).toBe(true);
    expect((await api.profile('mock-zainab-bello')).relation).toBe('received');
  });

  it('suggests your own times, both free first, and only takes those', async () => {
    const api = mock();
    const { items } = await api.suggestableTimes('mock-amara-eze');
    expect(items.length).toBeGreaterThan(0);
    const firstBusy = items.findIndex((time) => !time.bothFree);
    expect(items.slice(firstBusy === -1 ? items.length : firstBusy).some((t) => t.bothFree)).toBe(
      false,
    );
    const [first] = items;
    if (!first) throw new Error('No times');
    const picked = { date: first.date, slot: first.slot, start: first.start, end: first.end };
    await expect(
      api.sendRequest({
        recipientId: 'mock-amara-eze',
        examId: 'final-frca',
        note: undefined,
        suggestedTimes: [{ ...picked, start: '03:00' }],
      }),
    ).rejects.toBeInstanceOf(ApiError);
    const sent = await api.sendRequest({
      recipientId: 'mock-amara-eze',
      examId: 'final-frca',
      note: undefined,
      suggestedTimes: [picked],
    });
    expect(sent.suggestedTimes).toHaveLength(1);
    expect(sent.suggestedTimes[0]).toMatchObject(picked);
  });

  it('shares availability in profiles, and nothing for someone who keeps it private', async () => {
    const api = mock();
    const ifeoma = await api.profile('mock-ifeoma-nwosu');
    expect(ifeoma.availability.visible).toBe(true);
    expect(ifeoma.availability.timezone).toBe('Europe/London');
    expect(ifeoma.availability.windows.length).toBeGreaterThan(0);
    const priya = await api.profile('mock-priya-sharma');
    expect(priya.availability).toEqual({ visible: false, timezone: null, windows: [] });
    expect(priya.examDays).toEqual([]);
  });

  it('recommends people at or above the minimum score first, then the best of the rest', async () => {
    const page = await mock().discover({ ...BASE, recommended: true, limit: 3 });
    expect(namesOf(page)).toEqual(['Tom Walker', 'Ifeoma Nwosu', 'Kwame Mensah']);
    expect(page.total).toBe(7);
  });

  it('puts every shared exam match before any related one, even below the minimum', async () => {
    const page = await mock().discover({ ...BASE, recommended: true });
    expect(namesOf(page)).toEqual([
      'Tom Walker',
      'Ifeoma Nwosu',
      'Kwame Mensah',
      'Hannah Lewis',
      'Priya Sharma',
      'Amara Eze',
      'Grace Adeyemi',
    ]);
  });

  it('lists people on the chosen exam, then on exams in the same category', async () => {
    const page = await mock().discover({ ...BASE, examId: 'final-frca' });
    expect(namesOf(page)).toEqual([
      'Tom Walker',
      'Ifeoma Nwosu',
      'Kwame Mensah',
      'Amara Eze',
      'Hannah Lewis',
      'Grace Adeyemi',
    ]);
    const hannah = page.items.find((item) => item.name === 'Hannah Lewis');
    expect(hannah).toMatchObject({
      examId: 'final-frca',
      examName: 'Final FRCA',
      matchKind: 'category',
      theirExamId: 'primary-frca',
      theirExamName: 'Primary FRCA',
      categoryName: 'Anaesthetics',
    });
    expect(hannah?.reasons[0]).toEqual({
      kind: 'check',
      text: 'Preparing for a related exam: Primary FRCA (Anaesthetics)',
    });
    const ifeoma = page.items.find((item) => item.name === 'Ifeoma Nwosu');
    expect(ifeoma?.reasons.map((reason) => reason.kind)).toEqual(['check', 'check', 'time']);
    expect(ifeoma?.reasons[0]?.text).toBe('Also preparing for Final FRCA in Sep 2027');
  });

  it('never shows someone on a related exam who keeps to their own exam', async () => {
    const api = mock();
    for (const examId of ['final-frca', 'primary-frca', null]) {
      expect(namesOf(await api.discover({ ...BASE, examId }))).not.toContain('Daniel Boateng');
    }
    await expect(api.profile('mock-daniel-boateng')).rejects.toMatchObject({
      code: PARTNERS_ERROR_CODES.notFound,
    });
    // Priya keeps to Primary FRCA: shown there, never as related on Final FRCA.
    expect(namesOf(await api.discover({ ...BASE, examId: 'final-frca' }))).not.toContain(
      'Priya Sharma',
    );
  });

  it('shows a related match’s exam on the profile and accepts a request on your exam', async () => {
    const api = mock();
    const profile = await api.profile('mock-amara-eze');
    expect(profile.exam).toEqual({ id: 'edaic-part-1', name: 'EDAIC Part I', date: 'Jun 2027' });
    expect(profile.exams).toEqual([
      { id: 'edaic-part-1', name: 'EDAIC Part I', date: 'Jun 2027', shared: false, related: true },
    ]);
    await api.sendRequest({ recipientId: 'mock-amara-eze', examId: 'final-frca' });
    expect((await api.listRequests()).sent.map((entry) => entry.candidate.name)).toEqual([
      'Amara Eze',
    ]);
  });

  it('keeps one request per pair whatever the exam, and refuses partners', async () => {
    const api = mock();
    await api.sendRequest({ recipientId: 'mock-tom-walker', examId: 'final-frca' });
    const onPrimary = await api.discover({ ...BASE, examId: 'primary-frca' });
    expect(onPrimary.items.find((item) => item.name === 'Tom Walker')?.relation).toBe('requested');
    await expect(
      api.sendRequest({ recipientId: 'mock-tom-walker', examId: 'primary-frca' }),
    ).rejects.toMatchObject({ code: PARTNERS_ERROR_CODES.alreadyRequested });
    await expect(
      api.sendRequest({ recipientId: 'mock-chidi-obi', examId: 'final-frca' }),
    ).rejects.toMatchObject({ code: PARTNERS_ERROR_CODES.alreadyConnected });
    expect((await api.listRequests()).sent.map((entry) => entry.candidate.name)).toEqual([
      'Tom Walker',
    ]);
  });

  it('shows a partner every exam they prepare for, and others only the shared ones', async () => {
    const api = mock();
    expect((await api.profile('mock-chidi-obi')).exams).toEqual([
      { id: 'final-frca', name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
      { id: 'mrcp-part-1', name: 'MRCP Part 1', date: 'May 2027', shared: false, related: false },
    ]);
    expect((await api.profile('mock-tom-walker')).exams.map((exam) => exam.id)).toEqual([
      'final-frca',
      'primary-frca',
    ]);
  });

  it('has nobody in the empty and no-exams states', async () => {
    for (const state of ['empty', 'no-exams'] as const) {
      const api = mock(state);
      expect(await api.discover(BASE)).toEqual({
        total: 0,
        items: [],
        facets: { languages: [], countries: [] },
      });
      expect(await api.listPartners()).toEqual([]);
      expect(await api.listRequests()).toEqual({ received: [], sent: [] });
      expect((await api.overview()).counts).toEqual({ partners: 0, received: 0 });
      await expect(api.profile('mock-ifeoma-nwosu')).rejects.toMatchObject({
        code: PARTNERS_ERROR_CODES.notFound,
      });
    }
    expect((await mock('no-exams').overview()).myExams).toEqual([]);
    expect((await mock().overview()).rules).not.toHaveProperty('discoverDefaults');
  });

  it('keeps Settings › Blocked users, and blocking someone takes them out of Discover', async () => {
    const api = mock();
    expect((await api.listBlocks()).map((entry) => entry.name)).toEqual([
      'Lucas Moreau',
      'Olivia Grant',
    ]);
    await api.block('mock-kwame-mensah', 'discover');
    expect(namesOf(await api.discover(BASE))).not.toContain('Kwame Mensah');
  });

  it('shows the mock’s people on the page, with nothing filtered', async () => {
    preview = 'default';
    partnersApi.current = mock();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
          <FindPartners initialTab="discover" />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
    const list = await findCards();
    expect(within(list).getByRole('button', { name: 'View Ifeoma Nwosu’s profile' })).toBeTruthy();
    expect(within(list).queryByText('Chidi Obi')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).toBeNull();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    expect(within(column).getByRole('button', { name: /^Exam/ }).textContent).toContain(
      'All my exams',
    );
  });
});

describe('Discover', () => {
  it('shows recommended candidates with why they match, best first', async () => {
    renderPage();
    const list = await findCards();
    const names = within(list)
      .getAllByRole('button', { name: /^View .+’s profile$/ })
      .map((button) => button.textContent);
    expect(names[0]).toBe('Ifeoma Nwosu');
    expect(screen.getByRole('heading', { name: 'Recommended for you' })).toBeTruthy();
    expect(screen.getByText('Strong in Physics, your weak area')).toBeTruthy();
  });

  it('starts with everyone on all my exams, nothing filtered, each card naming the shared exams once', async () => {
    const discover = vi.fn();
    renderPage();
    const fake = partnersApi.current;
    partnersApi.current = {
      ...fake,
      discover: (query) => {
        discover(query);
        return fake.discover(query);
      },
    };
    const list = await findCards();
    expect(discover.mock.calls[0]?.[0]).toMatchObject({
      examId: null,
      matchSchedule: false,
      timezone: 'any',
      language: null,
      country: null,
    });
    expect(screen.getByText(/^Showing 6 of 9/)).toBeTruthy();
    // The first reason (from the API) names the exam; no separate "Matched on" line repeats it.
    expect(within(list).getAllByText('Same exam: Final FRCA').length).toBeGreaterThan(0);
    expect(within(list).queryByText(/^Matched on/)).toBeNull();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    expect(await optionsOf(column, /^Exam/)).toEqual([
      'All my exams',
      'Final FRCA',
      'Primary FRCA',
    ]);
    fireEvent.click(
      screen.getAllByRole('option').find((option) => option.textContent?.includes('Primary FRCA'))!,
    );
    expect(await screen.findByText(/^Showing 1 of 1/)).toBeTruthy();
    expect(screen.getByText('Priya Sharma')).toBeTruthy();
    expect(screen.getByText('Same exam: Primary FRCA')).toBeTruthy();
    expect(screen.queryByText(/^Matched on/)).toBeNull();
  });

  it('shows the add an exam state without any exam in My exams', async () => {
    renderPage('no-exams');
    expect(
      await screen.findByRole('heading', { name: 'Add an exam to find partners' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to My exams' }).getAttribute('href')).toBe(
      '/my-exams',
    );
    const column = screen.getByRole('complementary', { name: 'Filters' });
    // The fieldset turns them all off.
    expect(
      within(column).getByRole('checkbox', { name: 'Match my schedule' }).matches(':disabled'),
    ).toBe(true);
    expect(within(column).getByRole('link', { name: 'My exams' })).toBeTruthy();
  });

  it('loads the next page with Show more', async () => {
    renderPage();
    await findCards();
    const more = await screen.findByRole('button', { name: 'Show more' });
    expect(cardsIn(screen.getByRole('list', { name: 'Candidates' }))).toHaveLength(6);
    fireEvent.click(more);
    await waitFor(() =>
      expect(cardsIn(screen.getByRole('list', { name: 'Candidates' }))).toHaveLength(9),
    );
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('searches after a pause in typing', async () => {
    renderPage();
    await findCards();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search candidates' }), {
      target: { value: 'cardiff' },
    });
    expect(
      await screen.findByRole('heading', { name: 'Results for “cardiff”' }, { timeout: 2000 }),
    ).toBeTruthy();
    await waitFor(() =>
      expect(cardsIn(screen.getByRole('list', { name: 'Candidates' }))).toHaveLength(1),
    );
    expect(screen.getByText('Aisha Rahman')).toBeTruthy();
  });

  it('sends a connection request from the popup and confirms it with a toast', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Connect with Ifeoma Nwosu' });
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toBe(
      'Hi Ifeoma, I’m preparing for the Final FRCA in September. Would you like to practise together?',
    );
    expect(within(dialog).getByText(/Requests expire after 7 days\./)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(lastToast()).toMatchObject({
        title: 'Connection request sent',
        description: 'We’ll let you know when Ifeoma Nwosu replies.',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Connect with Ifeoma Nwosu' })).toBeNull(),
    );
    expect(screen.getAllByText('Requested').length).toBeGreaterThan(0);
    const requests = await partnersApi.current.listRequests();
    expect(requests.sent.map((request) => request.candidate.name)).toEqual(['Ifeoma Nwosu']);
  });

  it('explains a request that is already waiting instead of failing', async () => {
    renderPage();
    partnersApi.current.sendRequest = () =>
      Promise.reject(
        new ApiError({
          status: 409,
          code: PARTNERS_ERROR_CODES.alreadyRequested,
          message: 'Already requested.',
        }),
      );
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Tom Walker' }));
    const dialog = await screen.findByRole('dialog', { name: 'Connect with Tom Walker' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() =>
      expect(notifyInfo.mock.calls.at(-1)?.[0]).toMatchObject({
        title: 'A request is already waiting',
      }),
    );
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('opens the request limit when the server says the week’s requests are used', async () => {
    renderPage();
    partnersApi.current.sendRequest = () =>
      Promise.reject(
        new ApiError({
          status: 429,
          code: PARTNERS_ERROR_CODES.limitReached,
          message: 'Weekly limit reached.',
        }),
      );
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Tom Walker' }));
    const dialog = await screen.findByRole('dialog', { name: 'Connect with Tom Walker' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(
      await screen.findByRole('dialog', { name: 'You’ve reached this week’s request limit' }),
    ).toBeTruthy();
  });

  it('opens the profile with its sections, and Connect but no Message before connecting', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    expect(within(dialog).getAllByText('93% compatibility').length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText('Excellent match').length).toBeGreaterThan(0);
    for (const section of [
      'About',
      'I’m available to study',
      'Subjects',
      'Weak areas',
      'Why you match',
      'Stats',
    ]) {
      expect(await within(dialog).findByRole('region', { name: section })).toBeTruthy();
    }
    // The exams you share, highlighted under the name.
    const shared = within(dialog).getByRole('list', { name: 'You both prepare for' });
    expect(within(shared).getByText('Final FRCA')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Message' })).toBeNull();
    expect(within(dialog).queryByText(/once you’re connected/)).toBeNull();
    expect(within(dialog).getByRole('contentinfo')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('dialog', { name: 'Connect with Ifeoma Nwosu' })).toBeTruthy();
  });

  it('shows when they can study in your time, with their time zone noted', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    const section = await within(dialog).findByRole('region', { name: 'I’m available to study' });
    // Their two study evenings (14 and 16 Sep 2027, 6:00 PM to 9:00 PM London time).
    const week = within(section).getByRole('list', { name: 'Usual week' });
    expect(within(week).getAllByText('6:00 PM to 9:00 PM')).toHaveLength(2);
    expect(within(week).getAllByText('No study times')).toHaveLength(5);
    expect(within(section).getByText('Tue 14 Sept')).toBeTruthy();
    expect(
      within(section).getByText('Shown in your time. Ifeoma is on London time (GMT+0).'),
    ).toBeTruthy();
    expect(within(section).getByText('Tuesday 14 September 2027, Ifeoma can study')).toBeTruthy();
  });

  it('shows their study times and local time in 12-hour time with AM and PM', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    const section = await within(dialog).findByRole('region', { name: 'I’m available to study' });

    // The weekday lines and the "Next times" pills under the week strip.
    expect(within(section).getAllByText(/^6:00 PM to 9:00 PM/).length).toBeGreaterThanOrEqual(3);
    expect(section.textContent).not.toMatch(/\b\d\d:\d\d\b/);
    expect(within(dialog).getByText(/^\d{1,2}:\d\d [AP]M local time \(GMT/)).toBeTruthy();
  });

  it('says so, and shows no times, when they keep their availability private', async () => {
    renderPage();
    const sample = partnersApi.current;
    partnersApi.current = {
      ...sample,
      profile: async (id) => ({
        ...(await sample.profile(id)),
        availability: { visible: false, timezone: null, windows: [] },
        examDays: [],
      }),
    };
    fireEvent.click(await screen.findByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    const section = await within(dialog).findByRole('region', { name: 'I’m available to study' });
    expect(within(section).getByText('Ifeoma keeps their study times private.')).toBeTruthy();
    expect(within(section).queryByRole('table')).toBeNull();
    expect(within(section).queryByRole('list')).toBeNull();
  });

  it('never says “Exam days” for when someone can study', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    expect(
      await within(dialog).findByRole('heading', { name: 'I’m available to study' }),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/exam days/i)).toBeNull();
    const profile = JSON.stringify(messages.Partners.profile);
    expect(profile).not.toMatch(/exam days/i);
    expect(messages.Home).not.toMatchObject({ setup: { items: { 'exam-days': /exam days/i } } });
  });

  it('opens the profile from anywhere on the card, but Connect keeps its own action', async () => {
    renderPage();
    const list = await findCards();
    const card = [...cardsIn(list)].find((item) => item.textContent?.includes('Ifeoma Nwosu'));
    if (!(card instanceof HTMLElement)) throw new Error('No card');
    // One control opens it (the name, stretched over the card): no nested buttons.
    const open = within(card).getByRole('button', { name: 'View Ifeoma Nwosu’s profile' });
    expect(open.className).toContain('after:absolute');
    expect(open.className).toContain('after:inset-0');
    expect(card.className).toContain('relative');
    expect(open.querySelector('button')).toBeNull();
    const connect = within(card).getByRole('button', { name: 'Connect with Ifeoma Nwosu' });
    expect(connect.className).toContain('z-10');

    fireEvent.click(connect);
    expect(await screen.findByRole('dialog', { name: 'Connect with Ifeoma Nwosu' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Ifeoma Nwosu' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    open.focus();
    fireEvent.click(open);
    expect(await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' })).toBeTruthy();
  });

  it('suggests up to three of your times in the Connect popup and sends them', async () => {
    renderPage();
    const sendRequest = vi.spyOn(partnersApi.current, 'sendRequest');
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Tom Walker' }));
    const dialog = await screen.findByRole('dialog', { name: 'Connect with Tom Walker' });
    const group = within(dialog).getByRole('group', { name: /Suggest times/ });
    const boxes = await within(group).findAllByRole('checkbox');
    // Both free first: Tom studies on the same evenings.
    expect(boxes[0]?.closest('label')?.textContent).toContain('You’re both free');
    for (const box of boxes.slice(0, 2)) fireEvent.click(box);
    expect(within(group).getByText('2 of 3 chosen')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(sendRequest).toHaveBeenCalled());
    const sent = sendRequest.mock.calls[0]?.[0];
    expect(sent?.suggestedTimes).toEqual([
      { date: '2027-09-14', slot: 'evening', start: '18:00', end: '21:00' },
      { date: '2027-09-16', slot: 'evening', start: '18:00', end: '21:00' },
    ]);
  });

  it('shows the request limit instead of the connect popup once the week’s requests are used', async () => {
    renderPage('limit');
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Tom Walker' }));
    const limit = await screen.findByRole('dialog', {
      name: 'You’ve reached this week’s request limit',
    });
    expect(within(limit).getByText('5 of 5')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Connect with Tom Walker' })).toBeNull();
  });

  it('suggests how to widen the search when nothing matches', async () => {
    renderPage('empty');
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    await choose(column, /^Country/, 'My country (United Kingdom)');
    expect(
      await screen.findByRole('heading', { name: 'No candidates match these filters' }),
    ).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Include other countries/ }));
    expect(await findCards()).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Recommended for you' })).toBeTruthy();
  });

  it('keeps the filters on error and recovers with Try again', async () => {
    renderPage('error');
    expect((await screen.findByRole('alert')).textContent).toContain('We couldn’t load partners');
    preview = 'default';
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await findCards()).toBeTruthy();
  });

  it('disables Connect until the email is verified', async () => {
    renderPage('unverified');
    const connect = await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' });
    expect(screen.getByText(/Verify your email so other candidates can find you/)).toBeTruthy();
    expect(connect.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(connect);
    expect(screen.queryByRole('dialog', { name: 'Connect with Ifeoma Nwosu' })).toBeNull();
  });
});

describe('Filters: Reset', () => {
  it('stays inactive until a filter changes or something is searched', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    const reset = within(column).getByRole('button', { name: 'Reset' });
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    expect(reset.getAttribute('aria-disabled')).toBe('true');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search candidates' }), {
      target: { value: 'Physiology' },
    });
    expect((reset as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(reset);
    expect(
      (screen.getByRole('searchbox', { name: 'Search candidates' }) as HTMLInputElement).value,
    ).toBe('');
    expect((reset as HTMLButtonElement).disabled).toBe(true);
  });

  it('becomes active when a filter changes and inactive again when it is put back', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    const reset = within(column).getByRole('button', { name: 'Reset' });
    const schedule = within(column).getByRole('checkbox', { name: 'Match my schedule' });
    fireEvent.click(schedule);
    expect((reset as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(schedule);
    expect((reset as HTMLButtonElement).disabled).toBe(true);
  });

  it('in the phone panel, follows the choices made in the panel', async () => {
    globalThis.__mediaMatches = false;
    renderPage();
    await findCards();
    fireEvent.click(screen.getByRole('button', { name: /^Filters, \d+ applied$/ }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    const resets = within(panel).getAllByRole('button', { name: 'Reset' });
    resets.forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Match my schedule' }));
    resets.forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(false));
  });
});

describe('Filters: Reset goes back to nothing filtered', () => {
  it('puts back all my exams and no filters, then turns off', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    const reset = within(column).getByRole('button', { name: 'Reset' });
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    await choose(column, /^Exam/, 'Final FRCA');
    fireEvent.click(within(column).getByRole('checkbox', { name: 'Match my schedule' }));
    fireEvent.click(within(column).getByRole('radio', { name: 'Same' }));
    await choose(column, /^Country/, 'My country (United Kingdom)');
    expect((reset as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(reset);
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    const schedule = within(column).getByRole('checkbox', { name: 'Match my schedule' });
    expect((schedule as HTMLInputElement).checked).toBe(false);
    expect((within(column).getByRole('radio', { name: 'Any' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(within(column).getByRole('button', { name: /^Country/ }).textContent).toContain(
      'All countries',
    );
    expect(within(column).getByRole('button', { name: /^Exam/ }).textContent).toContain(
      'All my exams',
    );
    expect(await screen.findByText(/^Showing 6 of 9/)).toBeTruthy();
  });

  it('labels the near timezone with the hours set on the admin dashboard', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    expect(within(column).getByRole('radio', { name: '± 2 hours' })).toBeTruthy();
  });

  it('on phones, Reset in the panel goes back to the defaults and Show still counts', async () => {
    globalThis.__mediaMatches = false;
    renderPage();
    await findCards();
    fireEvent.click(screen.getByRole('button', { name: /^Filters, \d+ applied$/ }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Match my schedule' }));
    const resets = within(panel).getAllByRole('button', { name: 'Reset' });
    fireEvent.click(resets.at(-1)!);
    resets.forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(true));
    const show = await within(panel).findByRole('button', { name: 'Show 9 candidates' });
    expect((show as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('Filters: country, schedule and timezone', () => {
  it('starts at Filters · 0 with no chips, then counts My country and shows it as a chip', async () => {
    globalThis.__mediaMatches = false;
    renderPage();
    await findCards();
    expect(screen.queryByRole('list', { name: 'Applied filters' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filters, 0 applied' }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    await choose(panel, /^Country/, 'My country (United Kingdom)');
    fireEvent.click(await within(panel).findByRole('button', { name: /^Show \d+ candidates$/ }));
    expect(await screen.findByRole('button', { name: 'Filters, 1 applied' })).toBeTruthy();
    const chips = screen.getByRole('list', { name: 'Applied filters' });
    expect(within(chips).getByText('My country (United Kingdom)')).toBeTruthy();
  });

  it('offers All countries, My country, then the countries and languages on my exams', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    expect(await optionsOf(column, /^Country/)).toEqual([
      'All countries',
      'My country (United Kingdom)',
      'Ireland',
      'Nigeria',
    ]);
    fireEvent.click(within(column).getByRole('button', { name: /^Country/ }));
    expect(await optionsOf(column, /^Language/)).toEqual([
      'Any language',
      'English',
      'Igbo',
      'Yoruba',
    ]);
    fireEvent.click(within(column).getByRole('button', { name: /^Language/ }));
    // One exam narrows them to that exam's people.
    await choose(column, /^Exam/, 'Primary FRCA');
    expect(await screen.findByText(/^Showing 1 of 1/)).toBeTruthy();
    expect(await optionsOf(column, /^Country/)).toEqual([
      'All countries',
      'My country (United Kingdom)',
    ]);
  });

  it('turns off Match my schedule, with a link to add study days, when there are none', async () => {
    renderPage('no-schedule');
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    const schedule = within(column).getByRole('checkbox', { name: 'Match my schedule' });
    expect((schedule as HTMLInputElement).disabled).toBe(true);
    expect((schedule as HTMLInputElement).checked).toBe(false);
    expect(within(column).getByText(/to use this\./).textContent).toBe(
      'Add your study days in Availability to use this.',
    );
    expect(within(column).getByRole('link', { name: 'Availability' }).getAttribute('href')).toBe(
      '/availability',
    );
  });

  it('turns off the timezone range, with a link to Settings, without a timezone', async () => {
    renderPage('no-timezone');
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    for (const name of ['Any', '± 2 hours', 'Same']) {
      expect((within(column).getByRole('radio', { name }) as HTMLButtonElement).disabled).toBe(
        true,
      );
    }
    expect((within(column).getByRole('radio', { name: 'Any' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(within(column).getByText('Add your timezone in', { exact: false })).toBeTruthy();
    expect(within(column).getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe(
      '/settings/location',
    );
  });
});

describe('tabs', () => {
  it('switches with arrow keys and shows the counts', async () => {
    renderPage();
    const discover = await screen.findByRole('tab', { name: /Discover/ });
    expect(discover.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(discover, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /My partners/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(await screen.findByRole('list', { name: 'Your partners' })).toBeTruthy();
  });
});

describe('My partners', () => {
  it('schedules a session with that partner already invited', async () => {
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Schedule a session' }));
    expect(push).toHaveBeenCalledWith('/sessions/new?with=ben');
  });

  it('opens the conversation with that partner from Message', async () => {
    messagesApi.start.mockReset().mockResolvedValue({ id: 'c-ben' });
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Message' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/messages/c-ben'));
    expect(messagesApi.start).toHaveBeenCalledWith('ben');
  });

  it('says so when the conversation can’t be opened', async () => {
    messagesApi.start.mockReset().mockRejectedValue(new Error('offline'));
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Message' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(push).not.toHaveBeenCalledWith(expect.stringContaining('/messages'));
  });

  it('removes a partner after confirming and says so', async () => {
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove connection' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: /Remove Ben Turner from your partners\?/,
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Ben Turner removed' }));
    expect(
      within(screen.getByRole('list', { name: 'Your partners' })).queryByText('Ben Turner'),
    ).toBeNull();
    expect(screen.getByText('3 partners')).toBeTruthy();
  });

  it('puts the partner back and says so when removing fails', async () => {
    renderPage('default', 'partners');
    partnersApi.current.removePartner = () =>
      Promise.reject(new ApiError({ status: 500, code: 'INTERNAL', message: 'Boom' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove connection' }));
    const dialog = await screen.findByRole('alertdialog', { name: /Remove Ben Turner/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() =>
      expect(notifyError.mock.calls.at(-1)?.[0]).toMatchObject({
        title: 'That didn’t go through',
      }),
    );
    expect(await screen.findByText('Ben Turner')).toBeTruthy();
  });

  it('asks for a reason before sending a report', async () => {
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report' }));
    const dialog = await screen.findByRole('dialog', { name: 'Report Ben Turner' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(within(dialog).getByText('Choose what the problem is.')).toBeTruthy();
    expect(notifySuccess).not.toHaveBeenCalled();

    const report = vi.spyOn(partnersApi.current, 'report');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Repeatedly didn’t turn up' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Report sent' }));
    expect(report).toHaveBeenCalledWith({ userId: 'ben', reason: 'no-show', alsoBlock: false });
  });

  it('blocks a partner from the menu', async () => {
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Rahul Patel' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block' }));
    const dialog = await screen.findByRole('alertdialog', { name: /Block Rahul Patel/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Rahul Patel blocked' }));
    const blocks = await partnersApi.current.listBlocks();
    expect(blocks[0]).toMatchObject({ userId: 'rahul', source: 'partners' });
  });

  it('lists every exam a partner prepares for, marking the ones you share', async () => {
    renderPage('default', 'partners');
    const exams = await screen.findByRole('list', { name: 'Exams Ben Turner is preparing for' });
    const items = within(exams).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Final FRCA, you both prepare for it',
      'MRCP Part 1',
    ]);
  });

  it('shows a partner’s exams in their profile', async () => {
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'View profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ben Turner' });
    const exams = await within(dialog).findByRole('list', { name: 'Ben’s exams' });
    expect(within(exams).getByText(/you both prepare for it/)).toBeTruthy();
    expect(
      within(dialog).getByText('Ticked exams are ones you’re both preparing for.'),
    ).toBeTruthy();
  });

  it('points to Discover when there are no partners yet', async () => {
    renderPage('no-partners', 'partners');
    expect(await screen.findByRole('heading', { name: 'No partners yet' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discover partners' }));
    expect(screen.getByRole('tab', { name: /Discover/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});

describe('Requests', () => {
  /** Opens a request's ⋯ menu and picks an item. */
  async function chooseFromRequest(label: string, item: string) {
    const menu = await screen.findByRole('button', { name: label });
    fireEvent.click(menu);
    fireEvent.click(await screen.findByRole('menuitem', { name: item }));
    return menu;
  }

  it('has no visible Accept or Decline buttons, only a ⋯ menu per request', async () => {
    renderPage('default', 'requests');
    const menu = await screen.findByRole('button', { name: 'Actions for Grace Eze’s request' });
    expect(menu.getAttribute('aria-haspopup')).toBe('menu');
    expect(screen.queryByRole('button', { name: /^Accept/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Decline/ })).toBeNull();
    fireEvent.click(menu);
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual([
      'Accept',
      'Decline',
      'View profile',
      'Block',
      'Report',
    ]);
  });

  it('shows the times they suggested, in your time, marking the ones you’re both free', async () => {
    renderPage('default', 'requests');
    const times = await screen.findByRole('list', { name: 'Suggested times' });
    const items = within(times).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('Tue 14 Sept');
    expect(items[0]?.textContent).toContain('6:00 PM to 9:00 PM');
    expect(items[0]?.textContent).toContain('You’re both free');
    expect(items[1]?.textContent).not.toContain('You’re both free');
  });

  it('opens their profile from the menu', async () => {
    renderPage('default', 'requests');
    await chooseFromRequest('Actions for Kwame Asante’s request', 'View profile');
    expect(await screen.findByRole('dialog', { name: 'Kwame Asante' })).toBeTruthy();
  });

  it('blocks from a request after confirming, and the request goes', async () => {
    renderPage('default', 'requests');
    await chooseFromRequest('Actions for Kwame Asante’s request', 'Block');
    const confirm = await screen.findByRole('alertdialog', { name: /Block Kwame Asante/ });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Kwame Asante blocked' }));
    await waitFor(() => expect(screen.queryByText('Kwame Asante')).toBeNull());
    const blocks = await partnersApi.current.listBlocks();
    expect(blocks[0]).toMatchObject({ userId: 'kwame', source: 'requests' });
  });

  it('gives focus back to the request’s ⋯ when the block popup is cancelled', async () => {
    renderPage('default', 'requests');
    const menu = await chooseFromRequest('Actions for Kwame Asante’s request', 'Block');
    const confirm = await screen.findByRole('alertdialog', { name: /Block Kwame Asante/ });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.activeElement).toBe(menu));
    expect(screen.getByText('Kwame Asante')).toBeTruthy();
  });

  it('accepting adds a new partner and confirms the connection', async () => {
    renderPage('default', 'requests');
    await chooseFromRequest('Actions for Grace Eze’s request', 'Accept');
    await waitFor(() =>
      expect(lastToast()).toMatchObject({ title: 'You’re connected with Grace Eze' }),
    );
    expect(screen.queryByText('Grace Eze')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /My partners/ }));
    expect((await screen.findAllByText('New partner')).length).toBeGreaterThan(0);
  });

  it('declining is private and removes the request', async () => {
    renderPage('default', 'requests');
    await chooseFromRequest('Actions for Kwame Asante’s request', 'Decline');
    await waitFor(() =>
      expect(lastToast()).toMatchObject({
        title: 'Request declined',
        description: 'Kwame Asante won’t be told why.',
      }),
    );
    expect(screen.queryByText('Kwame Asante')).toBeNull();
  });

  it('shows the note and the expiry from the rules', async () => {
    renderPage('default', 'requests');
    expect(await screen.findByText(/Want to practise Pharmacology together\?/)).toBeTruthy();
    expect(screen.getByText(/Requests expire after 7 days\./)).toBeTruthy();
  });

  it('withdraws a request sent from Discover', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Connect with Tom Walker' }));
    const dialog = await screen.findByRole('dialog', { name: 'Connect with Tom Walker' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Connection request sent' }));

    fireEvent.click(screen.getByRole('tab', { name: /Requests/ }));
    const menu = await screen.findByRole('button', {
      name: 'Actions for your request to Tom Walker',
    });
    fireEvent.click(menu);
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual([
      'View profile',
      'Withdraw request',
    ]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Withdraw request' }));
    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Request withdrawn' }));
    expect((await partnersApi.current.listRequests()).sent).toHaveLength(0);
  });
});

describe('Partner profile', () => {
  it('keeps Message and Book a session for a partner', async () => {
    messagesApi.start.mockReset().mockResolvedValue({ id: 'c-ben' });
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'View profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ben Turner' });
    expect(within(dialog).getByRole('link', { name: 'Book a session' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Connect' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Message' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/messages/c-ben'));
  });
});

describe('Phones: popups are centred', () => {
  const isCentred = (dialog: HTMLElement) =>
    dialog.className.includes('m-auto') && !dialog.className.includes('rounded-t-2xl');

  it('sorts from a centred “Sort by” popup', async () => {
    globalThis.__mediaMatches = false;
    renderPage();
    await findCards();
    fireEvent.click(screen.getByRole('button', { name: 'Sort candidates: Best match' }));
    const dialog = screen.getByRole('dialog', { name: 'Sort by' });
    expect(isCentred(dialog)).toBe(true);
    expect(
      within(dialog).getByRole('radio', { name: 'Best match' }).getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Online now' }));
    expect(await screen.findByRole('button', { name: 'Sort candidates: Online now' })).toBeTruthy();
  });

  it('opens a partner’s actions in a centred popup and runs the chosen one', async () => {
    globalThis.__mediaMatches = false;
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Ben Turner' }));
    const dialog = screen.getByRole('dialog', { name: 'Ben Turner' });
    expect(isCentred(dialog)).toBe(true);
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove connection' }));
    const alert = await screen.findByRole('alertdialog', {
      name: /Remove Ben Turner/,
    });
    expect(isCentred(alert)).toBe(true);
  });

  it('opens a request’s actions in a centred popup and declines from it', async () => {
    globalThis.__mediaMatches = false;
    renderPage('default', 'requests');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Actions for Kwame Asante’s request' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Kwame Asante' });
    expect(isCentred(dialog)).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Request declined' }));
  });
});
