import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { NotificationApi } from '../../api/contract';
import { createMockNotificationApi } from '@tests/fixtures/notification-management/mock-notification-api';
import { TemplatesPage } from './templates-page';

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

const push = vi.fn();
const replace = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, back: vi.fn() }),
  usePathname: () => '/notifications',
  useSearchParams: () => search,
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  push.mockReset();
  toast.success.mockReset();
  replace.mockReset();
  search = new URLSearchParams();
  api = createMockNotificationApi({ latencyMs: 0 });
  signInWith(['notifications.view', 'notifications.manage']);
});

const rowOf = async (table: string, name: string) => {
  const list = await screen.findByRole('table', { name: table });
  const cell = await within(list).findByText(name);
  return cell.closest('tr') as HTMLElement;
};

describe('TemplatesPage', () => {
  it('lists email messages with channel counts, and opens the email editor', async () => {
    renderWithQueries(<TemplatesPage />);
    const row = await rowOf('Email messages', 'Session booked');
    expect(within(row).getByText('A session is booked')).toBeTruthy();
    expect(await screen.findByRole('tab', { name: /Push/ })).toBeTruthy();
    expect(screen.getByText(/Showing 1–8 of \d+ email messages/)).toBeTruthy();

    fireEvent.click(within(row).getByText('Sessions'));
    expect(push).toHaveBeenCalledWith('/settings/email-templates/candidate.session-booked');
  });

  it('switches channel through the address and shows push messages', async () => {
    renderWithQueries(<TemplatesPage />);
    fireEvent.click(await screen.findByRole('tab', { name: /Push/ }));
    expect(replace).toHaveBeenCalledWith('/notifications?channel=push', { scroll: false });
  });

  it('offers to clear a search that matches nothing', async () => {
    search = new URLSearchParams('channel=push');
    renderWithQueries(<TemplatesPage />);
    await screen.findByRole('table', { name: 'Push messages' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search messages' }), {
      target: { value: 'Birthday' },
    });
    expect(await screen.findByText('No messages match “Birthday”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(await screen.findAllByText('Session moved')).not.toHaveLength(0);
  });

  it('turns a message off with a reason, then shows it as off', async () => {
    search = new URLSearchParams('channel=push');
    renderWithQueries(<TemplatesPage />);
    const row = await rowOf('Push messages', 'Session moved');
    fireEvent.click(within(row).getByRole('button', { name: /Actions for Session moved/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Turn off' }));

    const dialog = await screen.findByRole('dialog', { name: 'Turn off “Session moved”?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    expect(await within(dialog).findByText(/Add a reason/)).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Too many pings this week' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: '“Session moved” push is off' }),
      ),
    );
    await waitFor(async () =>
      expect(within(await rowOf('Push messages', 'Session moved')).getByText('Off')).toBeTruthy(),
    );
  });

  it('sends a test and explains push tests go by email', async () => {
    search = new URLSearchParams('channel=push');
    renderWithQueries(<TemplatesPage />);
    const row = await rowOf('Push messages', 'Session moved');
    fireEvent.click(within(row).getByRole('button', { name: /Actions for Session moved/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Send a test' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send yourself a test' });
    expect(within(dialog).getByText('d••••@studipod.com')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send test' }));
    expect(await screen.findByText('We couldn’t send the test')).toBeTruthy();
    expect(screen.getByText('Tests go by email only for now')).toBeTruthy();
  });

  it('keeps always-on messages on and hides changes without notifications.manage', async () => {
    signInWith(['notifications.view']);
    renderWithQueries(<TemplatesPage />);
    const row = await rowOf('Email messages', 'Session booked');
    fireEvent.click(within(row).getByRole('button', { name: /Actions for Session booked/ }));
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Turn off' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Send a test' })).toBeNull();
  });

  it('explains the page needs notifications.view', () => {
    signInWith(['users.view']);
    renderWithQueries(<TemplatesPage />);
    expect(screen.getByText(/notifications.view permission/)).toBeTruthy();
  });

  it('warns when push is not set up, naming the settings for the API and the worker', async () => {
    api = createMockNotificationApi({ latencyMs: 0, pushAvailable: false });
    renderWithQueries(<TemplatesPage />);
    const warning = await screen.findByRole('alert');
    expect(within(warning).getByText('Push notifications aren’t set up')).toBeTruthy();
    for (const name of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']) {
      expect(within(warning).getByText(name).tagName).toBe('CODE');
    }
    expect(within(warning).getByText(/worker must be running/)).toBeTruthy();
    expect(warning.textContent).not.toContain('\u2014');
  });

  it('shows no push warning when push is set up', async () => {
    renderWithQueries(<TemplatesPage />);
    await rowOf('Email messages', 'Session booked');
    expect(screen.queryByText('Push notifications aren’t set up')).toBeNull();
  });
});
