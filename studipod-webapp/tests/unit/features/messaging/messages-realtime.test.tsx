import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MessagesApi } from '@/features/messaging/api';
import {
  MESSAGES_LIVE_POLL_MS,
  MESSAGES_POLL_MS,
  messagesPollMs,
  useConversationsQuery,
  useMessagesPollMs,
  useMessagesRealtime,
  useThreadQuery,
  useUnreadQuery,
} from '@/features/messaging/hooks/use-messages';
import { dispatchRealtime, useRealtimeStatusStore, type RealtimeStatus } from '@/lib/realtime';

import { conversationView, messageView } from './message-fixtures';

const api = {
  conversations: vi.fn<MessagesApi['conversations']>(),
  unread: vi.fn<MessagesApi['unread']>(),
  start: vi.fn<MessagesApi['start']>(),
  conversation: vi.fn<MessagesApi['conversation']>(),
  messages: vi.fn<MessagesApi['messages']>(),
  send: vi.fn<MessagesApi['send']>(),
  replyToStory: vi.fn<MessagesApi['replyToStory']>(),
  sendFile: vi.fn<MessagesApi['sendFile']>(),
  accept: vi.fn<MessagesApi['accept']>(),
  decline: vi.fn<MessagesApi['decline']>(),
  read: vi.fn<MessagesApi['read']>(),
  update: vi.fn<MessagesApi['update']>(),
  deleteForMe: vi.fn<MessagesApi['deleteForMe']>(),
  restore: vi.fn<MessagesApi['restore']>(),
  edit: vi.fn<MessagesApi['edit']>(),
  deleteForEveryone: vi.fn<MessagesApi['deleteForEveryone']>(),
  react: vi.fn<MessagesApi['react']>(),
  unreact: vi.fn<MessagesApi['unreact']>(),
  search: vi.fn<MessagesApi['search']>(),
  presenceSettings: vi.fn<MessagesApi['presenceSettings']>(),
  setPresenceSettings: vi.fn<MessagesApi['setPresenceSettings']>(),
  report: vi.fn<MessagesApi['report']>(),
} satisfies MessagesApi;

vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  messagesSource: () => 'http',
  loadMessagesApi: () => Promise.resolve(api),
}));

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** What Messages has on screen: the list, the badge and one open conversation. */
function OpenConversation({ id }: { id: string }) {
  useMessagesRealtime();
  useConversationsQuery();
  useUnreadQuery();
  useThreadQuery(id);
  return null;
}

const setChat = (status: RealtimeStatus) =>
  act(() =>
    useRealtimeStatusStore.setState((state) => ({
      statuses: { ...state.statuses, '/chat': status },
    })),
  );

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  useRealtimeStatusStore.setState({ statuses: { '/chat': 'off', '/notifications': 'off' } });
  api.conversations.mockResolvedValue({
    items: [conversationView()],
    unreadTotal: 0,
    restriction: null,
    requestsCount: 0,
  });
  api.unread.mockResolvedValue(0);
  api.messages.mockResolvedValue({ items: [messageView()], hasMore: false });
});

async function renderOpen(id = 'c-1') {
  render(<OpenConversation id={id} />, { wrapper: Providers });
  await waitFor(() => expect(api.messages).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(api.conversations).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(api.unread).toHaveBeenCalledTimes(1));
}

describe('Messages on socket events', () => {
  it('message:created loads the thread, the list and the badge again', async () => {
    await renderOpen();
    act(() => dispatchRealtime('message:created', { conversationId: 'c-1', messageId: 'm-9' }));
    await waitFor(() => expect(api.messages).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.conversations).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.unread).toHaveBeenCalledTimes(2));
  });

  it('message:updated loads the thread and the list (delivered, seen, removed)', async () => {
    await renderOpen();
    act(() => dispatchRealtime('message:updated', { conversationId: 'c-1', messageId: 'm-1' }));
    await waitFor(() => expect(api.messages).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.conversations).toHaveBeenCalledTimes(2));
    expect(api.unread).toHaveBeenCalledTimes(1);
  });

  it('an event about another conversation leaves the open thread alone', async () => {
    await renderOpen();
    act(() => dispatchRealtime('conversation:updated', { conversationId: 'c-2' }));
    await waitFor(() => expect(api.conversations).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.unread).toHaveBeenCalledTimes(2));
    expect(api.messages).toHaveBeenCalledTimes(1);
  });

  it('ignores events without the ids they need', async () => {
    await renderOpen();
    act(() => dispatchRealtime('message:created', { conversationId: 'c-1' }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(api.messages).toHaveBeenCalledTimes(1);
  });

  it('loads everything again when the chat socket comes back after a drop', async () => {
    await renderOpen();
    setChat('connected');
    setChat('disconnected');
    setChat('connected');
    await waitFor(() => expect(api.messages).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.conversations).toHaveBeenCalledTimes(2));
  });
});

describe('Messages polling', () => {
  it('slows to once a minute while the chat socket is connected, and speeds up when it drops', () => {
    const { result } = renderHook(() => useMessagesPollMs());
    expect(result.current).toEqual(MESSAGES_POLL_MS);
    expect(MESSAGES_POLL_MS).toEqual({ thread: 5_000, list: 15_000, badge: 60_000 });

    setChat('connected');
    expect(result.current).toEqual(MESSAGES_LIVE_POLL_MS);
    expect(result.current.thread).toBe(60_000);
    expect(result.current.list).toBe(60_000);

    setChat('disconnected');
    expect(result.current).toEqual(MESSAGES_POLL_MS);
    expect(messagesPollMs(true)).toBe(MESSAGES_LIVE_POLL_MS);
  });

  it('checks an open thread every 5 seconds without a socket, and not that often with one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await renderOpen();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_100);
      });
      expect(api.messages).toHaveBeenCalledTimes(2);

      setChat('connected');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20_000);
      });
      expect(api.messages).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
