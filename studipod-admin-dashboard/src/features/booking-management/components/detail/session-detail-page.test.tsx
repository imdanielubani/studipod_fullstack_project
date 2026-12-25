import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { BookingsApi } from '../../api/contract';
import { createMockBookingsApi } from '@tests/fixtures/booking-management/mock-bookings-api';

import { SessionDetailPage } from './session-detail-page';

let api: BookingsApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadBookingsApi: () => Promise.resolve(api),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('@/components/ui/toast', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notify: toast,
}));

vi.setConfig({ testTimeout: 15_000 });

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/bookings/ses_001',
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  Object.values(toast).forEach((fn) => fn.mockReset());
  api = createMockBookingsApi({ latencyMs: 0 });
  signInWith(['bookings.view', 'bookings.manage']);
});

async function upcomingId() {
  const page = await api.listSessions({
    tab: 'upcoming',
    filters: (await import('../../api/contract')).NO_SESSION_FILTERS,
    search: '',
    page: 1,
  });
  return page.items[0]!.id;
}

describe('SessionDetailPage', () => {
  it('shows the timeline, people and dispute message', async () => {
    renderWithQueries(<SessionDetailPage id="ses_017" />);
    expect(await screen.findByRole('heading', { name: 'Mock OSCE', level: 1 })).toBeTruthy();
    expect(screen.getByText('Kwame Mensah disputed the no-show')).toBeTruthy();
    expect(screen.getByText(/room never loaded/)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Kwame Mensah' })[0]).toHaveAttribute(
      'href',
      expect.stringContaining('/users/'),
    );
  });

  it('cancels a session only with a note', async () => {
    const id = await upcomingId();
    const cancel = vi.spyOn(api, 'cancelSession');
    renderWithQueries(<SessionDetailPage id={id} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel session' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel session' }));
    expect(await within(dialog).findByText('Add a note before you continue.')).toBeTruthy();
    expect(cancel).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Reported' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel session' }));
    await waitFor(() => expect(cancel).toHaveBeenCalledWith(id, 'Reported'));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(await screen.findByText('Cancelled by StudiPod')).toBeTruthy();
  });

  it('reverses a no-show with a note', async () => {
    const reverse = vi.spyOn(api, 'reverseNoShow');
    renderWithQueries(<SessionDetailPage id="ses_017" />);
    fireEvent.click(await screen.findByRole('button', { name: /Reverse no-show/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Room log' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Reverse no-show/ }));
    await waitFor(() =>
      expect(reverse).toHaveBeenCalledWith('ses_017', expect.any(String), 'Room log'),
    );
  });

  it('hides every action without bookings.manage', async () => {
    signInWith(['bookings.view']);
    renderWithQueries(<SessionDetailPage id="ses_017" />);
    expect(await screen.findByText('Kwame Mensah disputed the no-show')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reverse no-show|Cancel session/ })).toBeNull();
  });

  it('shows feedback with ratings, tags, study again and the private comment', async () => {
    renderWithQueries(<SessionDetailPage id="ses_015" />);
    const card = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(card).getByText('2 people rated this session.')).toBeTruthy();
    expect(within(card).getByText(/Comments are private to StudiPod/)).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Sarah Okafor' })).toHaveAttribute(
      'href',
      '/users/usr_sarah',
    );
    expect(within(card).getByText('5 of 5')).toBeTruthy();
    expect(within(card).getByText('4 of 5')).toBeTruthy();
    expect(within(card).getByText('Well prepared')).toBeTruthy();
    expect(within(card).getByText('Good questions')).toBeTruthy();
    expect(within(card).getAllByText('Yes')).toHaveLength(2);
    const comment = within(card).getByText(/flashcards ready for every drug class/);
    expect(comment.textContent).toContain('\n');
    expect(comment.className).toContain('whitespace-pre-wrap');
    expect(within(card).queryByText('Reported a problem')).toBeNull();
  });

  it('marks feedback that reported a problem and links to Moderation when allowed', async () => {
    signInWith(['bookings.view', 'moderation.view']);
    renderWithQueries(<SessionDetailPage id="ses_029" />);
    const card = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(card).getByText('Reported a problem')).toBeTruthy();
    expect(within(card).getAllByText('Connection problems')).toHaveLength(2);
    expect(within(card).getByText('2 of 5')).toBeTruthy();
    expect(within(card).getByText('No')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Open Moderation' })).toHaveAttribute(
      'href',
      '/moderation',
    );
  });

  it('hides the Moderation link without moderation.view', async () => {
    signInWith(['bookings.view']);
    renderWithQueries(<SessionDetailPage id="ses_029" />);
    const card = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(card).getByText('Reported a problem')).toBeTruthy();
    expect(within(card).queryByRole('link', { name: 'Open Moderation' })).toBeNull();
  });

  it('says when a completed session has no feedback yet', async () => {
    renderWithQueries(<SessionDetailPage id="ses_026" />);
    const card = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(card).getByText('No feedback yet')).toBeTruthy();
  });

  it('leaves feedback out of sessions that have not happened', async () => {
    const id = await upcomingId();
    renderWithQueries(<SessionDetailPage id={id} />);
    expect(await screen.findByRole('region', { name: 'People' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Feedback' })).toBeNull();
  });

  it('says when the session does not exist', async () => {
    renderWithQueries(<SessionDetailPage id="ses_missing" />);
    expect(await screen.findByText('We couldn’t find this session')).toBeTruthy();
  });
});
