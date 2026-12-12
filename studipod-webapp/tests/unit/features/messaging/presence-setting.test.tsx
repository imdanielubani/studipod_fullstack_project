import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MessagesApi } from '@/features/messaging/api';
import { useFindMessage } from '@/features/messaging/hooks/use-find-message';
import type { LiveMessages } from '@/features/messaging/hooks/use-live-messages';
import type { Conversation } from '@/features/messaging/lib/sample-messages';
import { PrivacySettings } from '@/features/settings/components/sections/privacy-settings';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';

const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: (content: unknown) => notifyError(content), dismiss: vi.fn() },
}));

const api = {
  presenceSettings: vi.fn<MessagesApi['presenceSettings']>(),
  setPresenceSettings: vi.fn<MessagesApi['setPresenceSettings']>(),
};
vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  messagesSource: () => 'http',
  loadMessagesApi: () => Promise.resolve(api),
}));

function renderPrivacy() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <PrivacySettings />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const onlineSwitch = () => screen.getByRole('switch', { name: /When you’re online or last seen/ });

beforeEach(() => {
  api.presenceSettings.mockReset();
  api.setPresenceSettings.mockReset();
  notifyError.mockClear();
  useSettingsStore.setState((state) => ({ privacy: { ...state.privacy, showOnline: true } }));
});

describe('Privacy › online status with the API', () => {
  it('shows the saved setting and saves a change', async () => {
    api.presenceSettings.mockResolvedValue({
      showOnline: false,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
    api.setPresenceSettings.mockResolvedValue({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
    renderPrivacy();
    await waitFor(() => expect(onlineSwitch().getAttribute('aria-checked')).toBe('false'));
    fireEvent.click(onlineSwitch());
    await waitFor(() => expect(api.setPresenceSettings).toHaveBeenCalledWith({ showOnline: true }));
    expect(onlineSwitch().getAttribute('aria-checked')).toBe('true');
  });

  it('switches back and says so when it could not be saved', async () => {
    api.presenceSettings.mockResolvedValue({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
    api.setPresenceSettings.mockRejectedValue(new Error('offline'));
    renderPrivacy();
    await waitFor(() => expect(api.presenceSettings).toHaveBeenCalled());
    fireEvent.click(onlineSwitch());
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Online status not changed' }),
      ),
    );
    expect(onlineSwitch().getAttribute('aria-checked')).toBe('true');
  });
});

const policyButton = () => screen.getByRole('button', { name: /Who can message you/ });

describe('Privacy › who can message you with the API', () => {
  it('shows the saved choice and saves each of the three options', async () => {
    api.presenceSettings.mockResolvedValue({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'partners',
    });
    api.setPresenceSettings.mockImplementation((change) =>
      Promise.resolve({
        showOnline: true,
        readReceipts: true,
        whoCanMessage: change.whoCanMessage ?? 'partners',
      }),
    );
    renderPrivacy();
    await waitFor(() => expect(policyButton().textContent).toContain('Partners only'));

    fireEvent.click(policyButton());
    fireEvent.click(await screen.findByRole('option', { name: 'Anyone on StudiPod' }));
    await waitFor(() =>
      expect(api.setPresenceSettings).toHaveBeenCalledWith({ whoCanMessage: 'everyone' }),
    );
    expect(screen.getByText(/can send you one message request/)).toBeTruthy();

    fireEvent.click(policyButton());
    fireEvent.click(await screen.findByRole('option', { name: 'Partners and groups' }));
    await waitFor(() =>
      expect(api.setPresenceSettings).toHaveBeenCalledWith({ whoCanMessage: 'partnersGroups' }),
    );
    expect(policyButton().textContent).toContain('Partners and groups');
  });

  it('puts the old choice back and says so when it could not be saved', async () => {
    api.presenceSettings.mockResolvedValue({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
    api.setPresenceSettings.mockRejectedValue(new Error('offline'));
    renderPrivacy();
    await waitFor(() => expect(api.presenceSettings).toHaveBeenCalled());
    fireEvent.click(policyButton());
    fireEvent.click(await screen.findByRole('option', { name: 'Partners only' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Couldn’t save who can message you' }),
      ),
    );
    expect(policyButton().textContent).toContain('Anyone on StudiPod');
  });
});

const receiptsSwitch = () => screen.getByRole('switch', { name: /Read receipts/ });

describe('Privacy › read receipts with the API', () => {
  it('shows the saved setting and saves a change', async () => {
    api.presenceSettings.mockResolvedValue({
      showOnline: true,
      readReceipts: false,
      whoCanMessage: 'everyone',
    });
    api.setPresenceSettings.mockResolvedValue({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
    renderPrivacy();
    await waitFor(() => expect(receiptsSwitch().getAttribute('aria-checked')).toBe('false'));
    expect(screen.getByText(/you don’t see when they’ve read yours/)).toBeTruthy();
    fireEvent.click(receiptsSwitch());
    await waitFor(() =>
      expect(api.setPresenceSettings).toHaveBeenCalledWith({ readReceipts: true }),
    );
    expect(receiptsSwitch().getAttribute('aria-checked')).toBe('true');
  });

  it('switches back and says so when it could not be saved', async () => {
    api.presenceSettings.mockResolvedValue({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
    api.setPresenceSettings.mockRejectedValue(new Error('offline'));
    renderPrivacy();
    await waitFor(() => expect(api.presenceSettings).toHaveBeenCalled());
    fireEvent.click(receiptsSwitch());
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Couldn’t save read receipts' }),
      ),
    );
    expect(receiptsSwitch().getAttribute('aria-checked')).toBe('true');
  });
});

describe('Finding an older search result', () => {
  const thread = (ids: string[], hasOlder: boolean) =>
    ({
      id: 'c-1',
      isLoaded: true,
      hasOlder,
      items: ids.map((id) => ({ kind: 'text', id })),
    }) as unknown as Conversation;

  it('loads older pages one at a time until the message shows', async () => {
    const loadOlder = vi.fn(() => Promise.resolve(true));
    const live = { loadOlder } as unknown as LiveMessages;
    const { result, rerender } = renderHook(
      ({ conversation }) => useFindMessage(conversation, 'm-1', live, true),
      { initialProps: { conversation: thread(['m-90'], true) } },
    );
    await waitFor(() => expect(loadOlder).toHaveBeenCalledTimes(1));
    expect(result.current).toBe(false);
    rerender({ conversation: thread(['m-40', 'm-90'], true) });
    await waitFor(() => expect(loadOlder).toHaveBeenCalledTimes(2));
    rerender({ conversation: thread(['m-1', 'm-40', 'm-90'], false) });
    expect(result.current).toBe(true);
    expect(loadOlder).toHaveBeenCalledTimes(2);
  });

  it('stops when there is nothing older', () => {
    const loadOlder = vi.fn(() => Promise.resolve(true));
    renderHook(() =>
      useFindMessage(
        thread(['m-90'], false),
        'm-1',
        { loadOlder } as unknown as LiveMessages,
        true,
      ),
    );
    expect(loadOlder).not.toHaveBeenCalled();
  });
});
