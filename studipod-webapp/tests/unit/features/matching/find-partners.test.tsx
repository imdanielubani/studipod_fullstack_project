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
import { createMockPartnersApi } from '@/features/matching/api/mock-partners-api';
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
import {
  parsePreview,
  parseTab,
  type PartnersPreview,
  type PartnersTab,
} from '@/features/matching/lib/sample-partners';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

/** The design state the mock answers with; each test sets it before rendering. */
let preview: PartnersPreview = 'default';
const partnersApi: { current: PartnersApi } = {
  current: createMockPartnersApi({ latencyMs: 0, preview: () => preview }),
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

function renderPage(state: PartnersPreview = 'default', tab: PartnersTab = 'discover') {
  preview = state;
  partnersApi.current = createMockPartnersApi({ latencyMs: 0, preview: () => preview });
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
  const overview = {
    homeCountry: 'GB',
    viewer: { hasTimezone: true, hasSchedule: true },
    myExams: [{ id: 'final-frca', name: 'Final FRCA' }],
    rules: { discoverDefaults: { matchSchedule: true, timezone: 'near', onlyMyCountry: true } },
  } as Parameters<typeof defaultFilters>[0];

  it('start on the main exam and the defaults set on the admin dashboard', () => {
    const filters = defaultFilters(overview);
    expect(filters).toMatchObject({
      exam: 'final-frca',
      timezone: 'near',
      language: null,
      country: 'GB',
    });
    // Exam, schedule, timezone and My country.
    expect(activeFilterCount(filters)).toBe(4);
    expect(activeFilterCount({ ...filters, education: ['doctorate'], language: 'en' })).toBe(6);
    expect(activeFilterCount({ ...filters, country: null })).toBe(3);
  });

  it('start with the filters the candidate can’t use turned off', () => {
    const missing = defaultFilters({
      ...overview,
      homeCountry: '',
      viewer: { hasTimezone: false, hasSchedule: false },
    });
    expect(missing).toMatchObject({ matchSchedule: false, timezone: 'any', country: null });
  });

  it('ask for nothing until an exam is chosen, and send My country as the country', () => {
    expect(discoverQuery({ ...defaultFilters(overview), exam: null }, '', 'best', 6)).toBeNull();
    const query = discoverQuery(defaultFilters(overview), ' Leeds ', 'best', 6);
    expect(query).toMatchObject({
      examId: 'final-frca',
      country: 'GB',
      q: 'Leeds',
      offset: 0,
      limit: 6,
    });
    expect(query).not.toHaveProperty('onlyMyCountry');
  });

  it('reset to the starting filters and are at the start only there, with nothing searched', () => {
    const defaults = defaultFilters(overview);
    expect(resetFilters(defaults)).toEqual(defaults);
    expect(isAtStart(defaults, defaults)).toBe(true);
    expect(isAtStart(resetFilters(defaults), defaults)).toBe(true);
    expect(isAtStart({ ...defaults, education: ['doctorate'] }, defaults)).toBe(false);
    expect(isAtStart({ ...defaults, country: null }, defaults)).toBe(false);
    expect(isAtStart({ ...defaults, exam: null }, defaults)).toBe(false);
    expect(isAtStart(defaults, defaults, 'Leeds')).toBe(false);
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
      options: { educationLevels: [], languages: [], countries: [{ code: 'GB', label: 'UK' }] },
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
    expect(parseTab('requests')).toBe('requests');
    expect(parseTab(undefined)).toBe('discover');
  });
});

describe('the development mock filters like the backend', () => {
  const BASE: DiscoverQuery = {
    examId: 'final-frca',
    matchSchedule: false,
    timezone: 'any',
    education: [],
    language: null,
    country: null,
    q: '',
    sort: 'best',
    offset: 0,
    limit: 50,
  };
  const pageFor = (query: Partial<DiscoverQuery>, state: PartnersPreview = 'default') =>
    createMockPartnersApi({ latencyMs: 0, preview: () => state }).discover({
      ...BASE,
      ...query,
    });
  const idsFor = async (query: Partial<DiscoverQuery>, state?: PartnersPreview) =>
    (await pageFor(query, state)).items.map((card) => card.id);

  it('compares timezones with the candidate’s own and leaves out people without one', async () => {
    const same = await idsFor({ timezone: 'same' });
    expect(same).not.toContain('oluwaseun');
    expect(same).not.toContain('mei');
    const near = await idsFor({ timezone: 'near' });
    expect(near).toContain('oluwaseun');
    expect(near).not.toContain('mei');
    // Without a timezone of their own, the filter is ignored.
    expect(await idsFor({ timezone: 'same' }, 'no-timezone')).toContain('mei');
    const mei = (await pageFor({})).items.find((card) => card.id === 'mei');
    expect(mei).toMatchObject({ gmtOffset: null, localTime: '' });
  });

  it('matches the schedule on a shared exam day, leaving out people who picked none', async () => {
    const matched = await idsFor({ matchSchedule: true });
    expect(matched).toContain('ifeoma');
    expect(matched).not.toContain('niamh');
    expect(matched).not.toContain('oluwaseun');
    expect(await idsFor({ matchSchedule: true }, 'no-schedule')).toContain('niamh');
  });

  it('filters by country and lists the exam’s own languages and countries', async () => {
    expect(await idsFor({ country: 'IE' })).toEqual(['niamh']);
    const page = await pageFor({ country: 'IE' });
    expect(page.facets?.countries).toEqual([
      { code: 'IE', label: 'Ireland', count: 1 },
      { code: 'NG', label: 'Nigeria', count: 1 },
      { code: 'GB', label: 'United Kingdom', count: 6 },
    ]);
    expect(page.facets?.languages.map((entry) => entry.code)).toEqual(['en', 'ig', 'yo']);
    const primary = await pageFor({ examId: 'primary-frca' });
    expect(primary.facets?.countries).toEqual([{ code: 'GB', label: 'United Kingdom', count: 1 }]);
  });

  it('never shows someone who hides their status as online', async () => {
    const cards = (await pageFor({ sort: 'online' })).items;
    expect(cards.find((card) => card.id === 'tom')?.isOnline).toBe(false);
    expect(cards.filter((card) => card.isOnline).map((card) => card.id)).toEqual(['ifeoma']);
    expect(cards[0]?.id).toBe('ifeoma');
  });

  it('sorts by sessions completed, then best match', async () => {
    expect(await idsFor({ sort: 'sessions' })).toEqual([
      'ifeoma',
      'james',
      'hannah',
      'niamh',
      'tom',
      'aisha',
      'oluwaseun',
      'mei',
    ]);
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

  it('loads the next page with Show more', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    fireEvent.click(within(column).getByRole('checkbox', { name: 'Match my schedule' }));
    fireEvent.click(within(column).getByRole('radio', { name: 'Any' }));
    await choose(column, /^Country/, 'All countries');
    const more = await screen.findByRole('button', { name: 'Show more' });
    expect(cardsIn(screen.getByRole('list', { name: 'Candidates' }))).toHaveLength(6);
    fireEvent.click(more);
    await waitFor(() =>
      expect(cardsIn(screen.getByRole('list', { name: 'Candidates' }))).toHaveLength(8),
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

  it('opens the profile with compatibility and Message, which starts a message request', async () => {
    messagesApi.start.mockReset().mockResolvedValue({ id: 'c-ifeoma' });
    push.mockClear();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    expect(within(dialog).getAllByText('93% compatibility').length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText('Excellent match').length).toBeGreaterThan(0);
    expect(within(dialog).queryByText('You can message Ifeoma once you’re connected.')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Message' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/messages/c-ifeoma'));
    expect(messagesApi.start).toHaveBeenCalledWith(expect.any(String));
  });

  it('leaves Message out for someone who only takes messages from partners', async () => {
    renderPage();
    const sample = partnersApi.current;
    partnersApi.current = {
      ...sample,
      profile: async (id) => ({ ...(await sample.profile(id)), canMessage: false }),
    };
    fireEvent.click(await screen.findByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    expect(
      await within(dialog).findByText('You can message Ifeoma once you’re connected.'),
    ).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Message' })).toBeNull();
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
    expect(screen.getByText(/Verify your email to connect/)).toBeTruthy();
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
    const doctorate = within(column).getByRole('checkbox', { name: 'Doctorate' });
    fireEvent.click(doctorate);
    expect((reset as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(doctorate);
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
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Doctorate' }));
    resets.forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(false));
  });
});

describe('Filters: Reset goes back to the defaults', () => {
  it('puts back the main exam and the admin defaults, then turns off', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    const reset = within(column).getByRole('button', { name: 'Reset' });
    fireEvent.click(within(column).getByRole('checkbox', { name: 'Doctorate' }));
    fireEvent.click(within(column).getByRole('radio', { name: 'Any' }));
    await choose(column, /^Country/, 'All countries');
    expect((reset as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(reset);
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    const doctorate = within(column).getByRole('checkbox', { name: 'Doctorate' });
    expect((doctorate as HTMLInputElement).checked).toBe(false);
    expect(
      (within(column).getByRole('radio', { name: '± 2 hours' }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(within(column).getByRole('button', { name: /^Country/ }).textContent).toContain(
      'My country (United Kingdom)',
    );
    expect(await findCards()).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Choose an exam to see partners' })).toBeNull();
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
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Doctorate' }));
    const resets = within(panel).getAllByRole('button', { name: 'Reset' });
    fireEvent.click(resets.at(-1)!);
    resets.forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(true));
    const show = await within(panel).findByRole('button', { name: 'Show 5 candidates' });
    expect((show as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('Filters: country, schedule and timezone', () => {
  it('counts My country in Filters · N and shows it as a chip on phones', async () => {
    globalThis.__mediaMatches = false;
    renderPage();
    await findCards();
    const chips = screen.getByRole('list', { name: 'Applied filters' });
    expect(within(chips).getByText('My country (United Kingdom)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Filters, 4 applied' }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    await choose(panel, /^Country/, 'All countries');
    fireEvent.click(await within(panel).findByRole('button', { name: /^Show \d+ candidates$/ }));
    expect(await screen.findByRole('button', { name: 'Filters, 3 applied' })).toBeTruthy();
    expect(screen.queryByText('My country (United Kingdom)')).toBeNull();
  });

  it('offers All countries, My country, then only the exam’s own countries and languages', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    expect(await optionsOf(column, /^Country/)).toEqual([
      'All countries',
      'My country (United Kingdom)',
    ]);
    fireEvent.click(within(column).getByRole('button', { name: /^Country/ }));
    fireEvent.click(within(column).getByRole('radio', { name: 'Any' }));
    fireEvent.click(within(column).getByRole('checkbox', { name: 'Match my schedule' }));
    // Yoruba comes in with Oluwaseun, who has no exam days (country isn't counted in facets).
    expect(await screen.findByText(/^Showing 6 of 6/)).toBeTruthy();
    expect(await optionsOf(column, /^Language/)).toEqual([
      'Any language',
      'English',
      'Igbo',
      'Yoruba',
    ]);
  });

  it('turns off Match my schedule, with a link to add exam days, when there are none', async () => {
    renderPage('no-schedule');
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    const schedule = within(column).getByRole('checkbox', { name: 'Match my schedule' });
    expect((schedule as HTMLInputElement).disabled).toBe(true);
    expect((schedule as HTMLInputElement).checked).toBe(false);
    expect(within(column).getByText(/to use this\./).textContent).toBe(
      'Add your exam days in My exams to use this.',
    );
    expect(within(column).getByRole('link', { name: 'My exams' }).getAttribute('href')).toBe(
      '/my-exams',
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

  it('goes to sessions to schedule with a partner', async () => {
    renderPage('default', 'partners');
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Chidi Okafor' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Schedule a session' }));
    expect(push).toHaveBeenCalledWith('/sessions');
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
  it('accepting adds a new partner and confirms the connection', async () => {
    renderPage('default', 'requests');
    fireEvent.click(await screen.findByRole('button', { name: 'Accept Grace Eze’s request' }));
    await waitFor(() =>
      expect(lastToast()).toMatchObject({ title: 'You’re connected with Grace Eze' }),
    );
    expect(screen.queryByText('Grace Eze')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /My partners/ }));
    expect((await screen.findAllByText('New partner')).length).toBeGreaterThan(0);
  });

  it('declining is private and removes the request', async () => {
    renderPage('default', 'requests');
    fireEvent.click(await screen.findByRole('button', { name: 'Decline Kwame Asante’s request' }));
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
    fireEvent.click(
      await screen.findByRole('button', { name: 'Withdraw your request to Tom Walker' }),
    );
    await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Request withdrawn' }));
    expect((await partnersApi.current.listRequests()).sent).toHaveLength(0);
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
});
