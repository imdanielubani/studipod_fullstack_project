import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { NotificationApi } from '../../api/contract';
import { createMockNotificationApi } from '@tests/fixtures/notification-management/mock-notification-api';
import { AnnouncementsPage } from './announcements-page';

let api: NotificationApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadNotificationApi: () => Promise.resolve(api),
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

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/notifications/announcements',
  useSearchParams: () => new URLSearchParams(),
}));

vi.setConfig({ testTimeout: 15_000 });

const ALL = ['notifications.view', 'notifications.announce'];

beforeEach(() => {
  Object.values(toast).forEach((fn) => fn.mockReset());
  api = createMockNotificationApi({ latencyMs: 0 });
  signInWith(ALL);
});

const enterCode = (code: string) =>
  fireEvent.paste(screen.getByLabelText('Digit 1 of 6'), {
    clipboardData: { getData: () => code },
  });

const write = (title: string, body: string) => {
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: title } });
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: body } });
};

describe('AnnouncementsPage', () => {
  it('shows the composer with live counters, preview and audience, and the history', async () => {
    renderWithQueries(<AnnouncementsPage />);
    expect(await screen.findByText('1,284 candidates today.')).toBeTruthy();
    expect(await screen.findByText('Reaches 1,284 candidates right now.')).toBeTruthy();
    const history = await screen.findByRole('list', { name: 'Announcements' });
    expect(within(history).getByText('New: study groups')).toBeTruthy();
    expect(within(history).getAllByText('Kemi Adeyemi', { exact: false }).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByRole('radio', { name: /Every active candidate/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Send now/ })).toBeChecked();

    write('Mock exams are here', 'Try a timed mock exam this week.');
    expect(screen.getByText('19 of 50 characters')).toBeTruthy();
    expect(screen.getByText('32 of 120 characters')).toBeTruthy();
    const preview = screen.getByLabelText('In-app notification preview');
    expect(within(preview).getByText('Mock exams are here')).toBeTruthy();

    const inApp = screen.getByRole('checkbox', { name: /In-app notification/ });
    expect(inApp).toBeChecked();
    expect(inApp).toBeDisabled();
    expect(screen.queryByText('Push notifications aren’t set up')).toBeNull();
  });

  it('shows what to fix before the review step', async () => {
    renderWithQueries(<AnnouncementsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Review and send' }));
    expect(screen.getByText('Add a title.')).toBeTruthy();
    expect(screen.getByText('Add a message.')).toBeTruthy();
    expect(screen.queryByText('Send this announcement?')).toBeNull();
    write('x'.repeat(51), 'Fine');
    expect(screen.getByText('Keep it to 50 characters.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Review and send' })).toBeDisabled();
  });

  it('counts past the limit while typing', async () => {
    renderWithQueries(<AnnouncementsPage />);
    await screen.findByRole('button', { name: 'Review and send' });
    write('x'.repeat(51), 'Fine');
    expect(screen.getByText('1 character over the limit of 50.')).toBeTruthy();
  });

  it('reviews, emails a code, rejects a wrong one and sends', async () => {
    renderWithQueries(<AnnouncementsPage />);
    await screen.findByRole('list', { name: 'Announcements' });
    write('Mock exams are here', 'Try a timed mock exam this week.');
    fireEvent.click(screen.getByRole('checkbox', { name: /Email/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Review and send' }));

    const review = await screen.findByRole('dialog', { name: 'Send this announcement?' });
    expect(within(review).getByText('In-app, push and email')).toBeTruthy();
    fireEvent.click(within(review).getByRole('button', { name: 'Send code' }));

    await screen.findByText('Enter the code we emailed you');
    enterCode('000000');
    fireEvent.click(screen.getByRole('button', { name: 'Send announcement' }));
    expect(await screen.findByText(/That code is incorrect\. 4 attempts left/)).toBeTruthy();

    enterCode('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Send announcement' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(toast.success.mock.calls[0]?.[0]).toMatchObject({ title: 'Announcement on its way' });

    const history = await screen.findByRole('list', { name: 'Announcements' });
    expect(await within(history).findByText('Mock exams are here')).toBeTruthy();
    expect(await screen.findByText(/One announcement can go out every 10 minutes/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Review and send' })).toBeDisabled();
  });

  it('picks an audience, counts it, and says it in words at review', async () => {
    renderWithQueries(<AnnouncementsPage />);
    await screen.findByText('Reaches 1,284 candidates right now.');
    write('Final FRCA study week', 'Join a study group this week.');
    fireEvent.click(screen.getByRole('radio', { name: /Only some candidates/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Review and send' }));
    expect(
      screen.getByText('Choose at least one country or exam, or send it to every candidate.'),
    ).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: /Add a country:/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'United Kingdom' }));
    fireEvent.click(screen.getByRole('button', { name: /Add an exam:/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Final FRCA' }));
    expect(screen.getByRole('button', { name: 'Remove United Kingdom' })).toBeTruthy();
    expect(await screen.findByText('Reaches 313 candidates right now.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Review and send' }));
    const review = await screen.findByRole('dialog', { name: 'Send this announcement?' });
    expect(
      within(review).getAllByText(
        'Candidates preparing for Final FRCA in the United Kingdom: 313 people',
      ).length,
    ).toBeGreaterThan(0);
    expect(within(review).getByText('As soon as you confirm the code')).toBeTruthy();
  });

  it('schedules for later with the code, then shows it as Scheduled', async () => {
    renderWithQueries(<AnnouncementsPage />);
    await screen.findByRole('list', { name: 'Announcements' });
    write('Mock exams are here', 'Try a timed mock exam this week.');
    fireEvent.click(screen.getByRole('radio', { name: /Schedule for later/ }));
    const date = screen.getByLabelText('Date');
    expect((date as HTMLInputElement).value).not.toBe('');

    fireEvent.change(date, { target: { value: '2020-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review and schedule' }));
    expect(screen.getByText('Choose a time at least 10 minutes from now.')).toBeTruthy();

    const day = new Date(Date.now() + 3 * 86_400_000);
    const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    fireEvent.change(date, { target: { value: iso } });
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '14:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review and schedule' }));

    const review = await screen.findByRole('dialog', { name: 'Schedule this announcement?' });
    expect(within(review).getByText(/at 2:00 PM \(/)).toBeTruthy();
    fireEvent.click(within(review).getByRole('button', { name: 'Send code' }));
    await screen.findByText(/to confirm scheduling this announcement/);
    enterCode('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Schedule announcement' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(toast.success.mock.calls[0]?.[0]).toMatchObject({ title: 'Announcement scheduled' });

    const history = await screen.findByRole('list', { name: 'Announcements' });
    expect(await within(history).findByText('Mock exams are here')).toBeTruthy();
    expect(within(history).getAllByText('Scheduled').length).toBe(2);
    // Scheduling hours away doesn't hold up sending now.
    expect(screen.queryByText(/One announcement can go out every 10 minutes/)).toBeNull();
  });

  it('cancels a scheduled announcement after asking', async () => {
    renderWithQueries(<AnnouncementsPage />);
    const history = await screen.findByRole('list', { name: 'Announcements' });
    expect(
      within(history).getByText('Candidates preparing for Final FRCA in the United Kingdom'),
    ).toBeTruthy();
    expect(within(history).getByText(/Cancelled by Kemi Adeyemi/)).toBeTruthy();
    fireEvent.click(
      within(history).getByRole('button', { name: 'Cancel “Final FRCA study week”' }),
    );
    const dialog = await screen
      .findByRole('alertdialog', { name: 'Cancel this announcement?' })
      .catch(() => screen.findByRole('dialog', { name: 'Cancel this announcement?' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel announcement' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(toast.success.mock.calls[0]?.[0]).toMatchObject({ title: 'Announcement cancelled' });
    await waitFor(() =>
      expect(within(history).queryByRole('button', { name: /^Cancel “/ })).toBeNull(),
    );
    expect(within(history).getAllByText(/Cancelled by Daniel Ubani/).length).toBe(1);
  });

  it('warns that push is not set up and turns the push option off', async () => {
    api = createMockNotificationApi({ latencyMs: 0, pushAvailable: false });
    renderWithQueries(<AnnouncementsPage />);
    expect(await screen.findByText('Push notifications aren’t set up')).toBeTruthy();
    expect(screen.getByText('VAPID_PRIVATE_KEY')).toBeTruthy();
    const push = await screen.findByRole('checkbox', { name: /Push notification/ });
    expect(push).toBeDisabled();
    expect(push).not.toBeChecked();
  });

  it('shows the history without the composer to people who can only view', async () => {
    signInWith(['notifications.view']);
    renderWithQueries(<AnnouncementsPage />);
    expect(await screen.findByText('You can view announcements')).toBeTruthy();
    expect(await screen.findByRole('list', { name: 'Announcements' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Review and send' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Cancel “/ })).toBeNull();
  });

  it('shows no access without notifications.view', () => {
    signInWith([]);
    renderWithQueries(<AnnouncementsPage />);
    expect(screen.getByText('You don’t have access to this page')).toBeTruthy();
  });
});
