import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as ApiModule from '../../api';
import type { NotificationApi } from '../../api/contract';
import { createMockNotificationApi } from '@tests/fixtures/notification-management/mock-notification-api';
import { EditorPage } from './editor-page';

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
  usePathname: () => '/notifications/push/session.accepted',
  useSearchParams: () => new URLSearchParams(),
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  toast.success.mockReset();
  api = createMockNotificationApi({ latencyMs: 0 });
  signInWith(['notifications.view', 'notifications.manage']);
});

const open = async () => {
  renderWithQueries(<EditorPage channel="push" messageKey="session.accepted" />);
  return (await screen.findByLabelText('Title')) as HTMLInputElement;
};

describe('EditorPage', () => {
  it('shows the wording with readable fields, a filled-in preview and the limits', async () => {
    const title = await open();
    expect(title.value).toBe('Session booked');
    const message = screen.getByLabelText('Message') as HTMLTextAreaElement;
    expect(message.value).toContain('{partner name}');
    expect(screen.getByText('14 of 50 characters')).toBeTruthy();
    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(within(preview).queryByText(/\{partner name\}/)).toBeNull();
    expect(screen.getByRole('region', { name: 'Fields' })).toBeTruthy();
  });

  it('blocks publishing a title that is too long or names an unknown field', async () => {
    const title = await open();
    fireEvent.change(title, { target: { value: 'x'.repeat(55) } });
    expect(screen.getAllByText('55 of 50 characters. Make it shorter.').length).toBeGreaterThan(0);
    expect(screen.getByText('1 unpublished change · 1 error to fix')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    fireEvent.change(title, { target: { value: 'Hi {nickname}' } });
    expect(
      screen.getAllByText(/\{nickname\} isn’t a field of this message/).length,
    ).toBeGreaterThan(0);
  });

  it('adds a field where the cursor is', async () => {
    const title = await open();
    fireEvent.change(title, { target: { value: 'With ' } });
    fireEvent.focus(title);
    title.setSelectionRange(5, 5);
    fireEvent.click(screen.getByRole('button', { name: 'partner name' }));
    expect(title.value).toBe('With {partner name}');
  });

  it('publishes with a reason and stores the field placeholders', async () => {
    const publish = vi.spyOn(api, 'publishTemplate');
    const title = await open();
    fireEvent.change(title, { target: { value: 'Booked with {partner name}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    const dialog = await screen.findByRole('dialog', { name: 'Publish this push message?' });
    expect(within(dialog).getByText('Booked with {partner name}')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Name the partner' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: '“Session booked” push published' }),
      ),
    );
    expect(publish).toHaveBeenCalledWith(
      'push',
      'session.accepted',
      expect.objectContaining({ title: 'Booked with {{partnerName}}', reason: 'Name the partner' }),
    );
    await waitFor(() => expect(screen.queryByText(/unpublished change/)).toBeNull());
  });

  it('shows a length error the server sends under the right field', async () => {
    vi.spyOn(api, 'publishTemplate').mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'notifications.too_long',
        message: 'Too long',
        requestId: 'req_1',
        meta: { field: 'body', max: 100 },
      }),
    );
    const title = await open();
    fireEvent.change(title, { target: { value: 'Booked' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Shorter title' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }));
    expect((await screen.findAllByText('Keep it to 100 characters.')).length).toBeGreaterThan(0);
  });

  it('discards changes after asking', async () => {
    const title = await open();
    fireEvent.change(title, { target: { value: 'Something else' } });
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard 1 change?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(title.value).toBe('Session booked'));
  });

  it('is read only without notifications.manage', async () => {
    signInWith(['notifications.view']);
    const title = await open();
    expect(title.disabled).toBe(true);
    expect(screen.getByText('You can view this message')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send a test' })).toBeNull();
  });

  it('says when the message does not exist', async () => {
    renderWithQueries(<EditorPage channel="push" messageKey="nothing.here" />);
    expect(await screen.findByText('We couldn’t find this message')).toBeTruthy();
  });
});
