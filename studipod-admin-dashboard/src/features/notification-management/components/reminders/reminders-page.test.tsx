import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { NotificationApi } from '../../api/contract';
import { createMockNotificationApi } from '@tests/fixtures/notification-management/mock-notification-api';
import { RemindersPage } from './reminders-page';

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

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/notifications/reminders',
  useSearchParams: () => search,
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  toast.success.mockReset();
  replace.mockReset();
  search = new URLSearchParams();
  api = createMockNotificationApi({ latencyMs: 0 });
  signInWith(['notifications.view', 'notifications.manage']);
});

describe('RemindersPage', () => {
  it('shows the session rule and when it last changed', async () => {
    renderWithQueries(<RemindersPage />);
    const first = (await screen.findByLabelText('First reminder')) as HTMLSelectElement;
    expect(first.value).toBe('24h');
    expect(screen.getByText(/^Changed /)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Billing' }));
    expect(replace).toHaveBeenCalledWith('/notifications/reminders?tab=billing', { scroll: false });
  });

  it('reviews changes and saves them with a reason', async () => {
    const save = vi.spyOn(api, 'saveReminderRule');
    renderWithQueries(<RemindersPage />);
    fireEvent.change(await screen.findByLabelText('First reminder'), { target: { value: '48h' } });
    expect(screen.getByText('Was 24 hours before')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Tell people when the room is open' }));
    expect(screen.getByText('2 unsaved changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Review & save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review 2 changes' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByText(/Add a reason/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Earlier first reminder' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Reminder rules saved' }),
      ),
    );
    expect(save).toHaveBeenCalledWith(
      'session',
      expect.objectContaining({ firstBefore: '48h', roomOpen: false }),
      'Earlier first reminder',
    );
    expect(await screen.findByText('Changed today')).toBeTruthy();
    expect(screen.queryByText(/unsaved change/)).toBeNull();
  });

  it('turns off asking for feedback after a session', async () => {
    const save = vi.spyOn(api, 'saveReminderRule');
    renderWithQueries(<RemindersPage />);
    const ask = await screen.findByRole('switch', { name: 'Ask for feedback after a session' });
    expect(ask).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(ask);
    expect(screen.getByText('1 unsaved change')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Review & save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review 1 change' });
    expect(within(dialog).getByText('Ask for feedback')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Too many notifications' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        'session',
        expect.objectContaining({ rateSession: false }),
        'Too many notifications',
      ),
    );
  });

  it('discards changes', async () => {
    renderWithQueries(<RemindersPage />);
    const first = (await screen.findByLabelText('First reminder')) as HTMLSelectElement;
    fireEvent.change(first, { target: { value: '12h' } });
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Discard changes',
      }),
    );
    await waitFor(() => expect(first.value).toBe('24h'));
  });

  it('saves inactivity reminders straight away', async () => {
    search = new URLSearchParams('tab=inactivity');
    renderWithQueries(<RemindersPage />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Send come back reminders' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Reminder rules saved' }),
      ),
    );
  });

  it('shows billing as not live yet, with every control off limits', async () => {
    search = new URLSearchParams('tab=billing');
    renderWithQueries(<RemindersPage />);
    expect(await screen.findByText('Billing isn’t live yet')).toBeTruthy();
    expect((screen.getByLabelText('Monthly plans') as HTMLSelectElement).disabled).toBe(true);
    for (const toggle of screen.getAllByRole('switch')) {
      expect((toggle as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('is read only without notifications.manage', async () => {
    signInWith(['notifications.view']);
    renderWithQueries(<RemindersPage />);
    expect(((await screen.findByLabelText('First reminder')) as HTMLSelectElement).disabled).toBe(
      true,
    );
    expect(screen.getByText('You can view these rules')).toBeTruthy();
  });
});
