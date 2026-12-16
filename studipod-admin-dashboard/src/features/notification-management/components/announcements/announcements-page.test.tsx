import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@/features/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { NotificationApi } from '../../api/contract';
import { createMockNotificationApi } from '../../api/mock-notification-api';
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
    expect(await screen.findByText('Goes to 1,284 candidates.', { exact: false })).toBeTruthy();
    const history = await screen.findByRole('list', { name: 'Sent announcements' });
    expect(within(history).getByText('New: study groups')).toBeTruthy();
    expect(within(history).getByText('Kemi Adeyemi', { exact: false })).toBeTruthy();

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
    await screen.findByRole('list', { name: 'Sent announcements' });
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

    const history = await screen.findByRole('list', { name: 'Sent announcements' });
    expect(await within(history).findByText('Mock exams are here')).toBeTruthy();
    expect(await screen.findByText(/One announcement can go out every 10 minutes/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Review and send' })).toBeDisabled();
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
    expect(await screen.findByRole('list', { name: 'Sent announcements' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Review and send' })).toBeNull();
  });

  it('shows no access without notifications.view', () => {
    signInWith([]);
    renderWithQueries(<AnnouncementsPage />);
    expect(screen.getByText('You don’t have access to this page')).toBeTruthy();
  });
});
