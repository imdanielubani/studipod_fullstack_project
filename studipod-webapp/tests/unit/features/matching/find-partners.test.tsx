import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as PartnersApiModule from '@/features/matching/api';
import { PARTNERS_ERROR_CODES, type PartnersApi } from '@/features/matching/api/contract';
import { createMockPartnersApi } from '@/features/matching/api/mock-partners-api';
import { FindPartners } from '@/features/matching/components/find-partners';
import {
  activeFilterCount,
  defaultFilters,
  discoverQuery,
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

beforeEach(() => {
  notifySuccess.mockClear();
  notifyInfo.mockClear();
  notifyError.mockClear();
  push.mockClear();
});

describe('filters', () => {
  const overview = {
    myExams: [{ id: 'final-frca', name: 'Final FRCA' }],
    rules: { discoverDefaults: { matchSchedule: true, timezone: 'near', onlyMyCountry: true } },
  } as Parameters<typeof defaultFilters>[0];

  it('start on the main exam and the defaults set on the admin dashboard', () => {
    const filters = defaultFilters(overview);
    expect(filters).toMatchObject({ exam: 'final-frca', timezone: 'near', language: null });
    expect(activeFilterCount(filters)).toBe(3);
    expect(activeFilterCount({ ...filters, education: ['doctorate'], language: 'en' })).toBe(5);
  });

  it('ask for nothing until an exam is chosen', () => {
    const reset = resetFilters(defaultFilters(overview));
    expect(discoverQuery(reset, '', 'best', 6)).toBeNull();
    expect(discoverQuery(defaultFilters(overview), ' Leeds ', 'best', 6)).toMatchObject({
      examId: 'final-frca',
      q: 'Leeds',
      offset: 0,
      limit: 6,
    });
  });

  it('fall back to safe defaults for unknown URL values', () => {
    expect(parsePreview('nonsense')).toBe('default');
    expect(parsePreview(['limit'])).toBe('limit');
    expect(parseTab('requests')).toBe('requests');
    expect(parseTab(undefined)).toBe('discover');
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
    fireEvent.click(within(column).getByRole('checkbox', { name: /Only my country/ }));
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

describe('Filters: the exam comes first', () => {
  it('Reset clears the exam, locks the other filters and asks for an exam', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    fireEvent.click(within(column).getByRole('checkbox', { name: 'Doctorate' }));
    fireEvent.click(within(column).getByRole('button', { name: 'Reset' }));

    expect(
      await screen.findByRole('heading', { name: 'Choose an exam to see partners' }),
    ).toBeTruthy();
    expect(
      within(column).getByText('Choose an exam first. The other filters open once you do.'),
    ).toBeTruthy();
    const doctorate = within(column).getByRole('checkbox', { name: 'Doctorate' });
    expect(doctorate.matches(':disabled')).toBe(true);

    fireEvent.click(within(column).getByRole('button', { name: /Exam/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Final FRCA' }));
    await waitFor(() => expect(doctorate.matches(':disabled')).toBe(false));
    expect(await findCards()).toBeTruthy();
  });

  it('labels the near timezone with the hours set on the admin dashboard', async () => {
    renderPage();
    await findCards();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    expect(within(column).getByRole('radio', { name: '± 2 hours' })).toBeTruthy();
  });

  it('on phones, Reset in the panel keeps Show disabled until an exam is chosen', async () => {
    globalThis.__mediaMatches = false;
    renderPage();
    await findCards();
    fireEvent.click(screen.getByRole('button', { name: /^Filters, \d+ applied$/ }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    expect(
      await within(panel).findByRole('button', { name: /^Show \d+ candidates?$/ }),
    ).toBeTruthy();
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Doctorate' }));
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Reset' }).at(-1)!);
    const show = within(panel).getByRole('button', { name: 'Choose an exam first' });
    expect((show as HTMLButtonElement).disabled).toBe(true);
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
