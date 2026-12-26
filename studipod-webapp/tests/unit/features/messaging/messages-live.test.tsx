import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES_ERROR_CODES, type MessagesApi } from '@/features/messaging/api';
import { toApiPersonReason } from '@/features/messaging/components/conversation-actions';
import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { MessagesBadgeSync } from '@/features/messaging/components/messages-sync';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';
import { dispatchRealtime } from '@/lib/realtime';

import { conversationView, messageView, SARAH_PERSON } from './message-fixtures';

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

/** The first message after an element in the thread (day dividers are skipped). */
function messageAfter(element: Element): string | undefined {
  let next = element.nextElementSibling;
  while (next && !next.hasAttribute('data-message-id')) next = next.nextElementSibling;
  return next?.textContent ?? undefined;
}

const thread = () => screen.getByRole('region', { name: 'Conversation with Sarah Kingsley' });

beforeEach(() => {
  registerSampleMessagePeople();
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
      requestsCount: 0,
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
  it('lists conversations from the API, with the Groups filter and no online status', async () => {
    renderMessages();
    const list = await screen.findByRole('list', { name: 'Conversations' });
    expect(within(list).getByText('Sarah Kingsley')).toBeTruthy();
    expect(within(list).getByText('See you at seven')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Groups/ })).toBeTruthy();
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

  it('still sends in an archived conversation when moving it back to All fails', async () => {
    const archived = conversationView({ isArchived: true });
    api.conversations.mockImplementation((filter) =>
      Promise.resolve({
        items: filter === 'archived' ? [archived] : [],
        unreadTotal: 0,
        restriction: null,
        requestsCount: 0,
      }),
    );
    api.update.mockRejectedValue(new Error('offline'));
    api.send.mockResolvedValue(
      messageView({ id: 'm-new', text: 'On my way', status: 'sent', at: new Date().toISOString() }),
    );
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      renderMessages({ conversationId: 'c-1' });
      const box = await screen.findByLabelText('Message to Sarah Kingsley');
      fireEvent.change(box, { target: { value: 'On my way' } });
      fireEvent.keyDown(box, { key: 'Enter' });
      await waitFor(() => expect(api.send).toHaveBeenCalledWith('c-1', 'On my way'));
      await waitFor(() => expect(api.update).toHaveBeenCalledWith('c-1', { isArchived: false }));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('keeps "1 new message" where the unread part started after you send', async () => {
    api.send.mockResolvedValue(
      messageView({ id: 'm-new', text: 'On my way', status: 'sent', at: new Date().toISOString() }),
    );
    renderMessages({ conversationId: 'c-1' });
    const divider = await within(await screen.findByRole('log')).findByRole('separator', {
      name: '1 new message',
    });
    expect(messageAfter(divider)).toContain('See you at seven');
    const box = screen.getByLabelText('Message to Sarah Kingsley');
    fireEvent.change(box, { target: { value: 'On my way' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    const after = within(screen.getByRole('log')).getByRole('separator', { name: '1 new message' });
    expect(messageAfter(after)).toContain('See you at seven');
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
      requestsCount: 0,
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
      requestsCount: 0,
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

  it('keeps the open conversation unread after Mark as unread (it is not read again)', async () => {
    let isMarkedUnread = false;
    api.conversations.mockImplementation((filter) =>
      Promise.resolve({
        items: filter === 'archived' ? [] : [conversationView({ unreadCount: 0, isMarkedUnread })],
        unreadTotal: 0,
        restriction: null,
        requestsCount: 0,
      }),
    );
    api.update.mockImplementation((_id, change) => {
      isMarkedUnread = change.isMarkedUnread ?? isMarkedUnread;
      return Promise.resolve(conversationView({ unreadCount: 0, isMarkedUnread }));
    });
    renderMessages({ conversationId: 'c-1' });
    await screen.findByLabelText('Message to Sarah Kingsley');
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mark as unread' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('c-1', { isMarkedUnread: true }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(api.read).not.toHaveBeenCalled();
    const stored = useMessagesStore.getState().conversations.find((entry) => entry.id === 'c-1');
    expect(stored?.isMarkedUnread).toBe(true);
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

  it('deletes for you straight away, and Undo shows it again through the API', async () => {
    api.deleteForMe.mockResolvedValue(undefined);
    api.restore.mockResolvedValue(undefined);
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
    // Saved at once: closing the tab now can't lose it.
    await waitFor(() => expect(api.deleteForMe).toHaveBeenCalledWith('c-1', 'm-1'));

    const toast = notifySuccess.mock.calls.at(-1)?.[0] as {
      title: string;
      action: { label: string; onClick: () => void };
    };
    expect(toast.title).toBe('Message deleted');
    act(() => toast.action.onClick());
    expect(await within(thread()).findByText('Shall we practise tonight?')).toBeTruthy();
    await waitFor(() => expect(api.restore).toHaveBeenCalledWith('c-1', 'm-1'));
  });

  it('puts the message back and says so when it could not be deleted', async () => {
    api.deleteForMe.mockRejectedValue(new Error('offline'));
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
    expect(await within(thread()).findByText('Shall we practise tonight?')).toBeTruthy();
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Message not deleted' }),
      ),
    );
    expect(api.restore).not.toHaveBeenCalled();
  });

  it('shows Online, then Last seen, from the API', async () => {
    api.conversations.mockImplementation((filter) =>
      Promise.resolve({
        items:
          filter === 'archived'
            ? []
            : [
                conversationView({
                  partner: {
                    ...SARAH_PERSON,
                    presence: { isOnline: true, lastSeenAt: null },
                  },
                }),
              ],
        unreadTotal: 1,
        restriction: null,
        requestsCount: 0,
      }),
    );
    renderMessages({ conversationId: 'c-1' });
    expect(
      await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByText(
        'Online · Anaesthetics trainee · Leeds',
      ),
    ).toBeTruthy();
  });

  it("shows the partner's profile photo in the list, the thread header and their messages", async () => {
    const photo = 'https://media.example.com/candidates/u-sarah/photo-1.webp';
    api.conversations.mockImplementation((filter) =>
      Promise.resolve({
        items:
          filter === 'archived'
            ? []
            : [conversationView({ partner: { ...SARAH_PERSON, avatarUrl: photo } })],
        unreadTotal: 1,
        restriction: null,
        requestsCount: 0,
      }),
    );
    renderMessages({ conversationId: 'c-1' });
    const region = await screen.findByRole('region', { name: /Sarah Kingsley/ });
    await within(region).findByText('Shall we practise tonight?');
    const photosIn = (element: Element) =>
      Array.from(element.querySelectorAll('img')).filter((image) => image.src === photo);
    const list = screen.getByRole('list', { name: 'Conversations' });
    expect(photosIn(list)).toHaveLength(1);
    // The header's avatar and the avatar beside their message.
    expect(photosIn(thread()).length).toBeGreaterThanOrEqual(2);
    const [first] = photosIn(list);
    if (first) fireEvent.error(first);
    // A photo that fails to load falls back to their initials.
    expect(photosIn(list)).toHaveLength(0);
    expect(within(list).getByText('SK')).toBeTruthy();
  });

  it('shows initials when the partner has no photo', async () => {
    renderMessages({ conversationId: 'c-1' });
    const list = await screen.findByRole('list', { name: 'Conversations' });
    await within(list).findByText('Sarah Kingsley');
    expect(list.querySelector('img')).toBeNull();
    expect(within(list).getByText('SK')).toBeTruthy();
  });

  it('shows "… is typing" when the other person types, until their message arrives', async () => {
    route = { conversationId: 'c-1' };
    // The app frame listens for chat events (MessagesBadgeSync); Messages draws them.
    render(
      <Providers>
        <MessagesBadgeSync />
        <MessagesFrame />
      </Providers>,
    );
    await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByText(
      'Shall we practise tonight?',
    );
    act(() => dispatchRealtime('typing', { conversationId: 'c-1' }));
    expect(await within(thread()).findByText('Sarah is typing…')).toBeTruthy();
    act(() => dispatchRealtime('message:created', { conversationId: 'c-1', messageId: 'm-3' }));
    await waitFor(() => expect(within(thread()).queryByText('Sarah is typing…')).toBeNull());
  });

  it('searches every message through the API and opens the match', async () => {
    api.search.mockResolvedValue({
      items: [
        {
          conversationId: 'c-1',
          message: messageView({ id: 'm-9', text: 'Bring the anticoagulant questions' }),
        },
      ],
      hasMore: false,
    });
    renderMessages();
    const search = await screen.findByRole('searchbox', {
      name: 'Search conversations and messages',
    });
    fireEvent.change(search, { target: { value: 'a' } });
    expect(await screen.findByText('Type 2 or more letters to search messages.')).toBeTruthy();
    expect(api.search).not.toHaveBeenCalled();
    fireEvent.change(search, { target: { value: 'anticoag' } });
    await waitFor(() => expect(api.search).toHaveBeenCalledWith('anticoag', {}));
    const match = await screen.findByRole('link', { name: /Bring the anticoagulant questions/ });
    expect(match.getAttribute('href')).toBe('/messages/c-1');
    expect(api.search).toHaveBeenCalledTimes(1);
  });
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

describe('Messages › edit, delete for everyone, reactions and replies', () => {
  // Their message two minutes ago, then yours a minute ago (the menus follow the clock).
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const justNow = () => minutesAgo(1);
  let theirs = messageView();
  const mine = (parts: Parameters<typeof messageView>[0] = {}) =>
    messageView({ at: justNow(), ...parts });
  beforeEach(() => {
    theirs = messageView({
      id: 'm-2',
      fromMe: false,
      text: 'See you at seven',
      status: null,
      at: minutesAgo(2),
    });
  });

  async function openThread() {
    renderMessages({ conversationId: 'c-1' });
    await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByText(
      'See you at seven',
    );
  }
  const openActions = (index: number) =>
    fireEvent.click(
      within(thread()).getAllByRole('button', { name: 'Actions for this message' })[
        index
      ] as HTMLElement,
    );

  it('edits your message: the composer holds it, Save sends it and "Edited" shows', async () => {
    api.messages.mockResolvedValue({ items: [theirs, mine()], hasMore: false });
    api.edit.mockResolvedValue(mine({ text: 'Shall we practise at eight?', editedAt: justNow() }));
    await openThread();
    openActions(1);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const box = screen.getByLabelText<HTMLTextAreaElement>('Message to Sarah Kingsley');
    expect(box.value).toBe('Shall we practise tonight?');
    expect(within(thread()).getByText('Editing message')).toBeTruthy();
    fireEvent.change(box, { target: { value: 'Shall we practise at eight?' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(within(thread()).getByText('Shall we practise at eight?')).toBeTruthy();
    expect(within(thread()).getByText('Edited')).toBeTruthy();
    await waitFor(() =>
      expect(api.edit).toHaveBeenCalledWith('c-1', 'm-1', 'Shall we practise at eight?'),
    );
    expect(box.value).toBe('');
    expect(within(thread()).queryByText('Editing message')).toBeNull();
  });

  it('cancels an edit with Escape and gives back what was being written', async () => {
    api.messages.mockResolvedValue({ items: [theirs, mine()], hasMore: false });
    await openThread();
    const box = screen.getByLabelText<HTMLTextAreaElement>('Message to Sarah Kingsley');
    fireEvent.change(box, { target: { value: 'Half a thought' } });
    openActions(1);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(box.value).toBe('Shall we practise tonight?');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.value).toBe('Half a thought');
    expect(api.edit).not.toHaveBeenCalled();
  });

  it('says why an edit was refused and shows the API’s copy again', async () => {
    api.messages.mockResolvedValue({ items: [theirs, mine()], hasMore: false });
    api.edit.mockRejectedValue(
      new ApiError({ status: 403, code: MESSAGES_ERROR_CODES.notEditable, message: 'Too late.' }),
    );
    await openThread();
    openActions(1);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const box = screen.getByLabelText('Message to Sarah Kingsley');
    fireEvent.change(box, { target: { value: 'Changed my mind' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Message not changed',
          description: expect.stringContaining('15 minutes'),
        }),
      ),
    );
    expect(await within(thread()).findByText('Shall we practise tonight?')).toBeTruthy();
  });

  it('offers Edit for 15 minutes and Delete for everyone for a day, on your messages only', async () => {
    api.messages.mockResolvedValue({
      items: [mine({ at: minutesAgo(20) }), theirs],
      hasMore: false,
    });
    await openThread();
    openActions(0);
    expect(await screen.findByRole('menuitem', { name: 'Delete for everyone' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    openActions(1);
    expect(await screen.findByRole('menuitem', { name: 'Reply' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Delete for everyone' })).toBeNull();
  });

  it('deletes for everyone after asking', async () => {
    api.messages.mockResolvedValue({ items: [theirs, mine()], hasMore: false });
    api.deleteForEveryone.mockResolvedValue(undefined);
    await openThread();
    openActions(1);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete for everyone' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete for everyone?' });
    expect(within(dialog).getByText(/Sarah Kingsley won’t see this message any more/)).toBeTruthy();
    expect(api.deleteForEveryone).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete for everyone' }));
    expect(await within(thread()).findByText('You deleted this message.')).toBeTruthy();
    await waitFor(() => expect(api.deleteForEveryone).toHaveBeenCalledWith('c-1', 'm-1'));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Deleted for everyone' }),
      ),
    );
  });

  it('reacts from the menu, and the chip takes it back', async () => {
    api.messages.mockResolvedValue({ items: [theirs, mine()], hasMore: false });
    api.react.mockResolvedValue({
      ...theirs,
      reactions: [{ emoji: '👍', count: 1, isMine: true }],
    });
    api.unreact.mockResolvedValue(undefined);
    await openThread();
    openActions(0);
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'React with 👍' }));
    const chip = await within(thread()).findByRole('button', {
      name: '👍: 1 reaction, including yours',
    });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(api.react).toHaveBeenCalledWith('c-1', 'm-2', '👍'));
    fireEvent.click(chip);
    await waitFor(() => expect(api.unreact).toHaveBeenCalledWith('c-1', 'm-2'));
  });

  it('replies to a message and shows what it quotes', async () => {
    api.messages.mockResolvedValue({ items: [theirs, mine()], hasMore: false });
    api.send.mockResolvedValue(
      mine({
        id: 'm-3',
        text: 'Seven works',
        status: 'sent',
        replyTo: {
          id: 'm-2',
          fromMe: false,
          text: 'See you at seven',
          isRemoved: false,
          isDeleted: false,
          attachment: null,
        },
      }),
    );
    await openThread();
    openActions(0);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reply' }));
    expect(within(thread()).getByText('Replying to Sarah Kingsley')).toBeTruthy();
    const box = screen.getByLabelText('Message to Sarah Kingsley');
    fireEvent.change(box, { target: { value: 'Seven works' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() =>
      expect(api.send).toHaveBeenCalledWith('c-1', 'Seven works', { replyToId: 'm-2' }),
    );
    expect(within(thread()).queryByText('Replying to Sarah Kingsley')).toBeNull();
    expect(
      within(thread()).getByRole('button', {
        name: 'Show the message from Sarah Kingsley this replies to',
      }),
    ).toBeTruthy();
  });

  it('scrolls to the quoted message, and the thread does not then jump back to the bottom', async () => {
    const reply = mine({
      id: 'm-3',
      text: 'Seven works',
      replyTo: {
        id: 'm-2',
        fromMe: false,
        text: 'See you at seven',
        isRemoved: false,
        isDeleted: false,
        attachment: null,
      },
    });
    api.messages.mockResolvedValue({ items: [theirs, reply], hasMore: false });
    const scrolls: string[] = [];
    // jsdom has neither: the thread calls them only when they exist.
    Element.prototype.scrollTo = vi.fn(() => scrolls.push('bottom'));
    Element.prototype.scrollIntoView = vi.fn(function scrollIntoView(this: Element) {
      scrolls.push(`into:${this.getAttribute('data-message-id') ?? ''}`);
    });
    try {
      renderMessages({ conversationId: 'c-1' });
      await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByText(
        'Seven works',
      );
      scrolls.length = 0;
      fireEvent.click(
        within(thread()).getByRole('button', {
          name: 'Show the message from Sarah Kingsley this replies to',
        }),
      );
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(scrolls).toContain('into:m-2');
      expect(scrolls.at(-1)).toBe('into:m-2');
    } finally {
      // @ts-expect-error jsdom has no scrollTo: put it back as it was.
      delete Element.prototype.scrollTo;
      // @ts-expect-error jsdom has no scrollIntoView: put it back as it was.
      delete Element.prototype.scrollIntoView;
    }
  });

  it('shows what the API says: Edited, deleted for everyone, quotes and reactions', async () => {
    api.messages.mockResolvedValue({
      items: [
        mine({ editedAt: justNow(), reactions: [{ emoji: '❤️', count: 1, isMine: false }] }),
        messageView({
          id: 'm-2',
          fromMe: false,
          text: null,
          isDeleted: true,
          status: null,
          at: justNow(),
        }),
        messageView({
          id: 'm-3',
          fromMe: false,
          text: 'Never mind',
          status: null,
          at: justNow(),
          replyTo: {
            id: 'm-2',
            fromMe: false,
            text: null,
            isRemoved: false,
            isDeleted: true,
            attachment: null,
          },
        }),
      ],
      hasMore: false,
    });
    renderMessages({ conversationId: 'c-1' });
    await screen.findByRole('region', { name: /Sarah Kingsley/ });
    expect(await within(thread()).findByText('Never mind')).toBeTruthy();
    expect(within(thread()).getByText('Edited')).toBeTruthy();
    expect(within(thread()).getAllByText('This message was deleted.').length).toBe(2);
    expect(within(thread()).getByRole('button', { name: '❤️: 1 reaction' })).toBeTruthy();
  });

  it('checks older pages again when something changes, so edits there show', async () => {
    let olderText = 'Are you free on Thursday?';
    api.messages.mockImplementation((_id, options) =>
      Promise.resolve(
        options?.before
          ? {
              items: [
                messageView({
                  id: 'm-0',
                  fromMe: false,
                  text: olderText,
                  at: '2026-12-10T09:00:00.000Z',
                  status: null,
                }),
              ],
              hasMore: false,
            }
          : { items: [messageView()], hasMore: true },
      ),
    );
    route = { conversationId: 'c-1' };
    render(
      <Providers>
        <MessagesBadgeSync />
        <MessagesFrame />
      </Providers>,
    );
    fireEvent.click(
      await within(await screen.findByRole('region', { name: /Sarah Kingsley/ })).findByRole(
        'button',
        { name: 'Load older messages' },
      ),
    );
    expect(await within(thread()).findByText('Are you free on Thursday?')).toBeTruthy();
    olderText = 'Are you free on Friday?';
    act(() => dispatchRealtime('message:updated', { conversationId: 'c-1', messageId: 'm-0' }));
    expect(await within(thread()).findByText('Are you free on Friday?')).toBeTruthy();
    expect(api.messages).toHaveBeenCalledWith('c-1', { before: 'm-1', limit: 100 });
    expect(within(thread()).queryByRole('button', { name: 'Load older messages' })).toBeNull();
  });
});
