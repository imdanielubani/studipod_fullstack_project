import { fireEvent, screen, waitFor } from '@testing-library/react';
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

vi.setConfig({ testTimeout: 40_000 });

beforeEach(() => {
  toast.success.mockReset();
  replace.mockReset();
  search = new URLSearchParams();
  api = createMockNotificationApi({ latencyMs: 0 });
  signInWith(['notifications.view', 'notifications.manage']);
});

describe('RemindersPage › Getting started', () => {
  it('shows the defaults and saves new timings without a reason', async () => {
    search = new URLSearchParams('tab=setup');
    const save = vi.spyOn(api, 'saveReminderRule');
    renderWithQueries(<RemindersPage />);
    const [finishFirst, availabilityFirst] = (await screen.findAllByLabelText(
      'First reminder',
    )) as HTMLSelectElement[];
    expect(finishFirst?.value).toBe('24');
    expect(availabilityFirst?.value).toBe('2');
    expect((screen.getByLabelText('Send from') as HTMLSelectElement).value).toBe('9');

    fireEvent.change(screen.getByLabelText('Send from'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Send the exam countdown' }));
    expect(screen.getByText('2 unsaved changes')).toBeTruthy();
    expect(screen.getByText('Was 9:00 AM')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        'setup',
        expect.objectContaining({ sendAtHour: 8, examCountdown: false }),
        undefined,
      ),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const rules = await api.getReminderRules();
    expect(rules.setup).toMatchObject({ sendAtHour: 8, examCountdown: false });
    expect(rules.setup.updatedBy?.name).toBe('Daniel Ubani');
  });

  it('blocks a second reminder that isn’t later than the first', async () => {
    search = new URLSearchParams('tab=setup');
    renderWithQueries(<RemindersPage />);
    const [, availabilityFirst] = await screen.findAllByLabelText('First reminder');
    fireEvent.change(availabilityFirst as HTMLElement, { target: { value: '7' } });
    expect(screen.getAllByText('Must be later than the first reminder.').length).toBeGreaterThan(0);
    const button = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});

describe('RemindersPage › Updates', () => {
  it('shows the channels off by default and saves a switch', async () => {
    search = new URLSearchParams('tab=digests');
    const save = vi.spyOn(api, 'saveReminderRule');
    renderWithQueries(<RemindersPage />);
    const email = await screen.findByRole('switch', { name: 'Also send it by email' });
    expect(email.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(email);
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        'digests',
        expect.objectContaining({ newPeopleEmail: true, weeklySummaryPush: false }),
        undefined,
      ),
    );
  });

  it('turns the extra channel off with its notice', async () => {
    search = new URLSearchParams('tab=digests');
    renderWithQueries(<RemindersPage />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Send the weekly summary' }));
    const pushes = screen.getAllByRole('switch', { name: 'Also send it by push' });
    expect((pushes.at(-1) as HTMLButtonElement).disabled).toBe(true);
  });
});
