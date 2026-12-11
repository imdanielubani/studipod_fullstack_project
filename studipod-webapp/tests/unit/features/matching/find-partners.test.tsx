import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FindPartners } from '@/features/matching/components/find-partners';
import {
  activeFilterCount,
  CANDIDATES,
  DEFAULT_FILTERS,
  discoverCandidates,
  parsePreview,
  parseTab,
  RESET_FILTERS,
  type PartnersPreview,
  type PartnersTab,
} from '@/features/matching/lib/sample-partners';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/partners',
}));

function renderPage(preview: PartnersPreview = 'default', tab: PartnersTab = 'discover') {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <FindPartners preview={preview} initialTab={tab} />
    </NextIntlClientProvider>,
  );
}

const lastToast = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description: string };

beforeEach(() => {
  notifySuccess.mockClear();
  push.mockClear();
});

describe('sample partner data', () => {
  it('only lists candidates for the chosen exam, best match first', () => {
    const list = discoverCandidates(CANDIDATES, DEFAULT_FILTERS, '', 'best');
    expect(list.every((entry) => entry.exam === 'final-frca')).toBe(true);
    expect(list.map((entry) => entry.match)).toEqual(
      [...list.map((entry) => entry.match)].sort((a, b) => b - a),
    );
  });

  it('searches names, cities and subjects', () => {
    expect(discoverCandidates(CANDIDATES, DEFAULT_FILTERS, 'cardiff', 'best')).toHaveLength(1);
    expect(discoverCandidates(CANDIDATES, DEFAULT_FILTERS, 'xyz', 'best')).toHaveLength(0);
  });

  it('counts the filters narrowing the list, not the home-country preference', () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(3);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, education: ['doctorate'] })).toBe(4);
  });

  it('falls back to safe defaults for unknown URL values', () => {
    expect(parsePreview('nonsense')).toBe('default');
    expect(parsePreview(['limit'])).toBe('limit');
    expect(parseTab('requests')).toBe('requests');
    expect(parseTab(undefined)).toBe('discover');
  });
});

describe('Discover', () => {
  it('shows recommended candidates with why they match', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Recommended for you' })).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Candidates' });
    expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(screen.getByText('Strong in Physics, your weak area')).toBeTruthy();
  });

  it('sends a connection request from the popup and confirms it with a toast', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Connect with Ifeoma Nwosu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Connect with Ifeoma Nwosu' });
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toBe(
      'Hi Ifeoma, I’m preparing for the Final FRCA in September. Would you like to practise together?',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    expect(lastToast()).toMatchObject({
      title: 'Connection request sent',
      description: 'We’ll let you know when Ifeoma Nwosu replies.',
    });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Connect with Ifeoma Nwosu' })).toBeNull(),
    );
    expect(screen.getAllByText('Requested').length).toBeGreaterThan(0);
  });

  it('opens the profile with compatibility and locks Message until connected', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'View Ifeoma Nwosu’s profile' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ifeoma Nwosu' });
    expect(within(dialog).getAllByText('93% compatibility').length).toBeGreaterThan(0);
    expect(within(dialog).getByText('You can message Ifeoma once you’re connected.')).toBeTruthy();
    expect(
      within(dialog)
        .getByRole('button', { name: /Message/ })
        .getAttribute('aria-disabled'),
    ).toBe('true');
  });

  it('shows the request limit instead of the connect popup once the week’s requests are used', async () => {
    renderPage('limit');
    fireEvent.click(screen.getByRole('button', { name: 'Connect with Tom Walker' }));
    expect(
      await screen.findByRole('dialog', { name: 'You’ve reached this week’s request limit' }),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Connect with Tom Walker' })).toBeNull();
  });

  it('suggests how to widen the search when nothing matches', () => {
    renderPage('empty');
    expect(screen.getByRole('heading', { name: 'No candidates match these filters' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Any educational level/ }));
    expect(screen.getByRole('heading', { name: 'Recommended for you' })).toBeTruthy();
  });

  it('keeps the filters on error and recovers with Try again', () => {
    renderPage('error');
    expect(screen.getByRole('alert').textContent).toContain('We couldn’t load partners');
    expect(screen.getByText('Error reference: 4PZ8-13')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('list', { name: 'Candidates' })).toBeTruthy();
  });

  it('disables Connect until the email is verified', () => {
    renderPage('unverified');
    expect(screen.getByText(/Verify your email to connect/)).toBeTruthy();
    const connect = screen.getByRole('button', { name: 'Connect with Ifeoma Nwosu' });
    expect(connect.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(connect);
    expect(screen.queryByRole('dialog', { name: 'Connect with Ifeoma Nwosu' })).toBeNull();
  });
});

describe('Filters: the exam comes first', () => {
  it('lists nobody and counts no exam until one is chosen', () => {
    expect(discoverCandidates(CANDIDATES, RESET_FILTERS, '', 'best')).toHaveLength(0);
    expect(activeFilterCount(RESET_FILTERS)).toBe(activeFilterCount(DEFAULT_FILTERS) - 1);
  });

  it('Reset clears the exam, locks the other filters and asks for an exam', async () => {
    renderPage();
    const column = screen.getByRole('complementary', { name: 'Filters' });
    fireEvent.click(within(column).getByRole('button', { name: 'Reset' }));

    expect(
      await screen.findByRole('heading', { name: 'Choose an exam to see partners' }),
    ).toBeTruthy();
    expect(
      within(column).getByText('Choose an exam first. The other filters open once you do.'),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'No candidates match these filters' })).toBeNull();
    const doctorate = within(column).getByRole('checkbox', { name: 'Doctorate' });
    expect(doctorate.matches(':disabled')).toBe(true);

    fireEvent.click(within(column).getByRole('button', { name: /Exam/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Final FRCA' }));
    await waitFor(() => expect(doctorate.matches(':disabled')).toBe(false));
    expect(screen.queryByRole('heading', { name: 'Choose an exam to see partners' })).toBeNull();
    expect(screen.getByRole('list', { name: /candidates/i })).toBeTruthy();
  });

  it('on phones, Reset in the panel keeps Show disabled until an exam is chosen', () => {
    globalThis.__mediaMatches = false;
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /^Filters, \d+ applied$/ }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Reset' }).at(-1)!);
    const show = within(panel).getByRole('button', { name: 'Choose an exam first' });
    expect((show as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('tabs', () => {
  it('switches with arrow keys and shows the counts', () => {
    renderPage();
    const discover = screen.getByRole('tab', { name: /Discover/ });
    expect(discover.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(discover, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /My partners/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('list', { name: 'Your partners' })).toBeTruthy();
  });
});

describe('My partners', () => {
  it('removes a partner after confirming and says so', async () => {
    renderPage('default', 'partners');
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove connection' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: /Remove Ben Turner from your partners\?/,
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(lastToast()).toMatchObject({ title: 'Ben Turner removed' });
    expect(
      within(screen.getByRole('list', { name: 'Your partners' })).queryByText('Ben Turner'),
    ).toBeNull();
    expect(screen.getByText('3 partners')).toBeTruthy();
  });

  it('asks for a reason before sending a report', async () => {
    renderPage('default', 'partners');
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report' }));
    const dialog = await screen.findByRole('dialog', { name: 'Report Ben Turner' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(within(dialog).getByText('Choose what the problem is.')).toBeTruthy();
    expect(notifySuccess).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Repeatedly didn’t turn up' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(lastToast()).toMatchObject({ title: 'Report sent' });
  });

  it('goes to sessions to schedule with a partner', () => {
    renderPage('default', 'partners');
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Chidi Okafor' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Schedule a session' }));
    expect(push).toHaveBeenCalledWith('/sessions');
  });

  it('points to Discover when there are no partners yet', () => {
    renderPage('no-partners', 'partners');
    expect(screen.getByRole('heading', { name: 'No partners yet' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discover partners' }));
    expect(screen.getByRole('tab', { name: /Discover/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});

describe('Requests', () => {
  it('accepting adds a new partner and confirms the connection', () => {
    renderPage('default', 'requests');
    fireEvent.click(screen.getByRole('button', { name: 'Accept Grace Eze’s request' }));
    expect(lastToast()).toMatchObject({ title: 'You’re connected with Grace Eze' });
    expect(screen.queryByText('Grace Eze')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /My partners/ }));
    expect(screen.getAllByText('New partner').length).toBeGreaterThan(0);
  });

  it('declining is private and removes the request', () => {
    renderPage('default', 'requests');
    fireEvent.click(screen.getByRole('button', { name: 'Decline Kwame Asante’s request' }));
    expect(lastToast()).toMatchObject({
      title: 'Request declined',
      description: 'Kwame Asante won’t be told why.',
    });
    expect(screen.queryByText('Kwame Asante')).toBeNull();
  });
});

describe('Phones: popups are centred', () => {
  const isCentred = (dialog: HTMLElement) =>
    dialog.className.includes('m-auto') && !dialog.className.includes('rounded-t-2xl');

  it('sorts from a centred “Sort by” popup', async () => {
    globalThis.__mediaMatches = false;
    renderPage();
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
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ben Turner' }));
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
