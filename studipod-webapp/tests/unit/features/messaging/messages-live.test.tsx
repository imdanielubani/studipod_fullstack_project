import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES_ERROR_CODES, type MessagesApi } from '@/features/messaging/api';
import { toApiPersonReason } from '@/features/messaging/components/conversation-actions';
import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { MessagesBadgeSync } from '@/features/messaging/components/messages-sync';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { SAMPLE_CONVERSATIONS } from '@/features/messaging/lib/sample-messages';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

import { conversationView, messageView } from './message-fixtures';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    dismiss: vi.fn(),
  },
}));

let route: { conversationId?: string } = {};
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => (route.conversationId ? `/messages/${route.conversationId}` : '/messages'),
  useParams: () => (route.conversationId ? { conversationId: route.conversationId } : {}),
  useSearchParams: () => new URLSearchParams(),
}));

const api = {
  conversations: vi.fn<MessagesApi['conversations']>(),
  unread: vi.fn<MessagesApi['unread']>(),
  start: vi.fn<MessagesApi['start']>(),
  conversation: vi.fn<MessagesApi['conversation']>(),
  messages: vi.fn<MessagesApi['messages']>(),
  send: vi.fn<MessagesApi['send']>(),
  read: vi.fn<MessagesApi['read']>(),
  update: vi.fn<MessagesApi['update']>(),
  deleteForMe: vi.fn<MessagesApi['deleteForMe']>(),
  report: vi.fn<MessagesApi['report']>(),
} satisfies MessagesApi;

// Messages talks to the API (not the built-in sample) in these tests.
vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  messagesSource: () => 'http',
  loadMessagesApi: () => Promise.resolve(api),
}));

const partners = { listBlocks: vi.fn(), block: vi.fn(), unblock: vi.fn() };
vi.mock('@/features/matching/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadPartnersApi: () => Promise.resolve(partners),
}));

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

function renderMessages(next: typeof route = {}) {
  route = next;
  return render(
    <Providers>
      <MessagesFrame />
    </Providers>,
  );
}

const thread = () => screen.getByRole('region', { name: 'Conversation with Sarah Kingsley' });

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  partners.listBlocks.mockReset().mockResolvedValue([]);
  partners.block.mockReset().mockResolvedValue(undefined);
  partners.unblock.mockReset().mockResolvedValue(undefined);
  notifySuccess.mockClear();
  notifyError.mockClear();
  api.conversations.mockImplementation((filter) =>
    Promise.resolve({
      items: filter === 'archived' ? [] : [conversationView()],
      unreadTotal: 1,
      restriction: null,
    }),
  );
  api.messages.mockResolvedValue({
    items: [
      messageView(),
      messageView({ id: 'm-2', fromMe: false, text: 'See you at seven', status: null }),
    ],
    hasMore: false,
  });
  api.read.mockResolvedValue(undefined);
  api.unread.mockResolvedValue(1);
  api.update.mockResolvedValue(conversationView());
  useMessagesStore.setState({
    mode: 'sample',
    seed: null,
    conversations: SAMPLE_CONVERSATIONS,
    restriction: null,
    unreadTotal: null,
    hiddenIds: [],
    liveStatus: 'loading',
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Messages with the API', () => {
  it('lists conversations from the API without groups or online status', async () => {
    renderMessages();
    const list = await screen.findByRole('list', { name: 'Conversations' });
    expect(within(list).getByText('Sarah Kingsley')).toBeTruthy();
    expect(within(list).getByText('See you at seven')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /Groups/ })).toBeNull();
    expect(api.conversations).toHaveBeenCalledWith('all');
    expect(api.conversations).toHaveBeenCalledWith('archived');
  });

  it('opens a thread, loads its messages and reads it', async () => {
    renderMessages({ conversationId: 'c-1' });
    expect(
      await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByText(
        'Shall we practise tonight?',
      ),
    ).toBeTruthy();
    await waitFor(() => expect(api.read).toHaveBeenCalledWith('c-1'));
    expect(api.messages).toHaveBeenCalledWith('c-1', { limit: 50 });
    // No presence from the API: profession and city instead of Online or Last seen.
    expect(within(thread()).queryByText(/Online|Last seen/)).toBeNull();
    expect(within(thread()).getAllByText('Anaesthetics trainee · Leeds').length).toBeGreaterThan(0);
  });

  it('loads older messages above, with before, until there are none left', async () => {
    api.messages.mockImplementation((_id, options) =>
      Promise.resolve(
        options?.before
          ? {
              items: [
                messageView({
                  id: 'm-0',
                  fromMe: false,
                  text: 'Are you free on Thursday?',
                  at: '2026-12-10T09:00:00.000Z',
                  status: null,
                }),
              ],
              hasMore: false,
            }
          : { items: [messageView()], hasMore: true },
      ),
    );
    renderMessages({ conversationId: 'c-1' });
    fireEvent.click(
      await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByRole(
        'button',
        { name: 'Load older messages' },
      ),
    );
    expect(await within(thread()).findByText('Are you free on Thursday?')).toBeTruthy();
    expect(api.messages).toHaveBeenCalledWith('c-1', { before: 'm-1', limit: 50 });
    expect(within(thread()).getByText('Shall we practise tonight?')).toBeTruthy();
    expect(within(thread()).queryByRole('button', { name: 'Load older messages' })).toBeNull();
  });

  it('says when older messages could not be loaded, and keeps the button', async () => {
    api.messages.mockImplementation((_id, options) =>
      options?.before
        ? Promise.reject(new Error('offline'))
        : Promise.resolve({ items: [messageView()], hasMore: true }),
    );
    renderMessages({ conversationId: 'c-1' });
    fireEvent.click(
      await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByRole(
        'button',
        { name: 'Load older messages' },
      ),
    );
    expect(
      await within(thread()).findByText('We couldn’t load older messages. Try again.'),
    ).toBeTruthy();
    expect(within(thread()).getByRole('button', { name: 'Load older messages' })).toBeTruthy();
  });

  it('sends a message and shows it straight away', async () => {
    api.send.mockResolvedValue(
      messageView({ id: 'm-new', text: 'On my way', status: 'sent', at: new Date().toISOString() }),
    );
    renderMessages({ conversationId: 'c-1' });
    const box = await screen.findByLabelText('Message to Sarah Kingsley');
    fireEvent.change(box, { target: { value: 'On my way' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(within(thread()).getByText('On my way')).toBeTruthy();
    await waitFor(() => expect(api.send).toHaveBeenCalledWith('c-1', 'On my way'));
    await waitFor(() =>
      expect(
        useMessagesStore.getState().conversations[0]?.items.some((item) => item.id === 'm-new'),
      ).toBe(true),
    );
  });

  it('says when sending is paused, until when, and offers Retry', async () => {
    api.send.mockRejectedValue(
      new ApiError({
        status: 403,
        code: MESSAGES_ERROR_CODES.restricted,
        message: 'Paused',
        meta: { until: '2026-12-19T10:00:00.000Z' },
      }),
    );
    renderMessages({ conversationId: 'c-1' });
    const box = await screen.findByLabelText('Message to Sarah Kingsley');
    fireEvent.change(box, { target: { value: 'Hello' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(notifyError.mock.calls[0]?.[0]).toMatchObject({ title: 'Sending messages is paused' });
    expect(notifyError.mock.calls[0]?.[0]).toMatchObject({
      description: 'You can send messages again from Saturday 19 December.',
    });
    expect(await within(thread()).findByRole('button', { name: 'Retry' })).toBeTruthy();
  });

  it('replaces the composer with the restriction note', async () => {
    api.conversations.mockResolvedValue({
      items: [conversationView({ canMessage: false, cantMessageReason: 'restricted' })],
      unreadTotal: 0,
      restriction: { until: '2026-12-19T10:00:00.000Z' },
    });
    renderMessages({ conversationId: 'c-1' });
    expect(await screen.findByText('Sending messages is paused')).toBeTruthy();
    expect(screen.getByText(/send messages again from Saturday 19 December/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See details' }).getAttribute('href')).toBe(
      '/settings/account-standing',
    );
    expect(screen.queryByLabelText('Message to Sarah Kingsley')).toBeNull();
  });

  it('says when you are no longer partners', async () => {
    api.conversations.mockResolvedValue({
      items: [conversationView({ canMessage: false, cantMessageReason: 'notConnected' })],
      unreadTotal: 0,
      restriction: null,
    });
    renderMessages({ conversationId: 'c-1' });
    expect(
      await screen.findByText(
        'You’re no longer partners with Sarah Kingsley, so you can’t send new messages.',
      ),
    ).toBeTruthy();
  });

  it('mutes and archives with PATCH', async () => {
    renderMessages({ conversationId: 'c-1' });
    await screen.findByLabelText('Message to Sarah Kingsley');
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mute notifications' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('c-1', { isMuted: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Archive conversation' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('c-1', { isArchived: true }));
  });

  it('blocks through Find partners with the Messages source', async () => {
    renderMessages({ conversationId: 'c-1' });
    await screen.findByLabelText('Message to Sarah Kingsley');
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Block Sarah Kingsley' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Block/ }));
    await waitFor(() => expect(partners.block).toHaveBeenCalledWith('u-sarah', 'messages'));
  });

  it('deletes for you once Undo has passed', async () => {
    api.deleteForMe.mockResolvedValue(undefined);
    renderMessages({ conversationId: 'c-1' });
    await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByText(
      'Shall we practise tonight?',
    );
    fireEvent.click(
      within(thread()).getAllByRole('button', {
        name: 'Actions for this message',
      })[0] as HTMLElement,
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete for me' }));
    expect(within(thread()).queryByText('Shall we practise tonight?')).toBeNull();
    expect(api.deleteForMe).not.toHaveBeenCalled();
    // The thread checks again every 5 seconds; the deleted message stays hidden meanwhile.
    await waitFor(() => expect(api.messages.mock.calls.length).toBeGreaterThan(1), {
      timeout: 6_000,
    });
    expect(within(thread()).queryByText('Shall we practise tonight?')).toBeNull();
    await waitFor(() => expect(api.deleteForMe).toHaveBeenCalledWith('c-1', 'm-1'), {
      timeout: 8_000,
    });
  }, 15_000);
});

describe('Messages badge', () => {
  it('takes the unread count from GET /messages/unread', async () => {
    api.unread.mockResolvedValue(4);
    render(
      <Providers>
        <MessagesBadgeSync />
      </Providers>,
    );
    await waitFor(() => expect(useMessagesStore.getState().unreadTotal).toBe(4));
  });
});

describe('reporting a person', () => {
  it('uses the Messages API name for no-shows', () => {
    expect(toApiPersonReason('no-show')).toBe('noShow');
    expect(toApiPersonReason('harassment')).toBe('harassment');
  });
});
