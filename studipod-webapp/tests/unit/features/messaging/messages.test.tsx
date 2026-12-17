import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePageHeaderStore } from '@/features/app-shell/lib/page-header';
import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import {
  filterConversations,
  parsePreview,
  previewOf,
  SAMPLE_CONVERSATIONS,
  searchMessages,
  withInvite,
} from '@/features/messaging/lib/sample-messages';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

const push = vi.fn();
let route: { conversationId?: string; preview?: string } = {};
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => (route.conversationId ? `/messages/${route.conversationId}` : '/messages'),
  useParams: () => (route.conversationId ? { conversationId: route.conversationId } : {}),
  useSearchParams: () => new URLSearchParams(route.preview ? { preview: route.preview } : {}),
}));

function renderMessages(next: typeof route = {}) {
  route = next;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <MessagesFrame />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

type Toast = {
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
};
const lastToast = () => notifySuccess.mock.calls.at(-1)?.[0] as Toast;

const thread = (name: string) => screen.getByRole('region', { name: `Conversation with ${name}` });
const isCentred = (dialog: HTMLElement) =>
  dialog.className.includes('m-auto') && !dialog.className.includes('rounded-t-2xl');

beforeEach(() => {
  notifySuccess.mockClear();
  push.mockClear();
  useMessagesStore.setState({ mode: 'sample', seed: null, conversations: SAMPLE_CONVERSATIONS });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('sample messages', () => {
  it('counts unread conversations: new messages and a new partner not opened yet', () => {
    const unread = filterConversations(SAMPLE_CONVERSATIONS, 'unread').map((entry) => entry.id);
    expect(unread).toEqual(['final-frca-sep-2027', 'grace']);
  });

  it('lists the newest conversation first and keeps archived ones out of All', () => {
    const archived = SAMPLE_CONVERSATIONS.map((entry) =>
      entry.id === 'sarah' ? { ...entry, isArchived: true } : entry,
    );
    expect(filterConversations(SAMPLE_CONVERSATIONS, 'all')[0]?.id).toBe('sarah');
    expect(filterConversations(archived, 'all').some((entry) => entry.id === 'sarah')).toBe(false);
    expect(filterConversations(archived, 'archived').map((entry) => entry.id)).toEqual(['sarah']);
  });

  it('searches the words of messages and the names of conversations', () => {
    const byWords = searchMessages(SAMPLE_CONVERSATIONS, 'anticoag');
    expect(byWords.messages.map((match) => match.message.id)).toEqual(['s-5']);
    expect(byWords.conversations).toHaveLength(0);
    expect(searchMessages(SAMPLE_CONVERSATIONS, 'rahul').conversations).toHaveLength(1);
    expect(searchMessages(SAMPLE_CONVERSATIONS, '   ').messages).toHaveLength(0);
  });

  it('words the list preview by who wrote last', () => {
    const find = (id: string) => SAMPLE_CONVERSATIONS.find((entry) => entry.id === id)!;
    expect(previewOf(find('final-frca-sep-2027'))).toMatchObject({
      by: 'member',
      firstName: 'Chidi',
    });
    expect(previewOf(find('rahul'))).toMatchObject({ kind: 'invite', byMe: true });
    expect(previewOf(find('grace'))).toEqual({ kind: 'new' });
  });

  it('falls back to the default state for unknown previews', () => {
    expect(parsePreview('nonsense')).toBe('default');
    expect(parsePreview(['invite'])).toBe('invite');
  });
});

describe('messages store', () => {
  it('sends a message to the top of the list and brings an archived one back to All', () => {
    const store = useMessagesStore.getState();
    store.setArchived('ben', true);
    store.send('ben', 'Hello again', { isOffline: false });
    const conversations = useMessagesStore.getState().conversations;
    const ben = conversations.find((entry) => entry.id === 'ben')!;
    expect(ben.isArchived).toBe(false);
    expect(ben.items.at(-1)).toMatchObject({ kind: 'text', text: 'Hello again', status: 'sent' });
    expect(ben.items.at(-2)).toMatchObject({ kind: 'date', label: 'Today' });
    expect(filterConversations(conversations, 'all')[0]?.id).toBe('ben');
  });

  it('marks a message sent offline as not sent', () => {
    const id = useMessagesStore.getState().send('sarah', 'Late', { isOffline: true });
    const sarah = useMessagesStore.getState().conversations.find((entry) => entry.id === 'sarah')!;
    expect(sarah.items.find((item) => item.id === id)).toMatchObject({ status: 'failed' });
  });

  it('puts a deleted message back where it was on Undo', () => {
    const store = useMessagesStore.getState();
    const removed = store.removeMessage('sarah', 's-2')!;
    expect(removed.index).toBe(2);
    store.restoreMessage('sarah', removed.item, removed.index);
    const sarah = useMessagesStore.getState().conversations.find((entry) => entry.id === 'sarah')!;
    expect(sarah.items[2]?.id).toBe('s-2');
  });
});

describe('Messages on tablet and desktop', () => {
  it('shows the list beside a prompt to choose a conversation, with none opened for you', () => {
    renderMessages();
    expect(screen.getByRole('heading', { name: 'Messages', level: 1 })).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Conversations' });
    expect(within(list).getAllByRole('link')).toHaveLength(6);
    expect(screen.getByRole('heading', { name: 'Choose a conversation' })).toBeTruthy();
    expect(screen.getByText('Select a chat on the left to read and reply.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Conversation with Sarah Kelly' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Unread, 2 unread conversations' })).toBeTruthy();
  });

  it('closes the open chat from its row or the close button', () => {
    renderMessages({ conversationId: 'sarah' });
    expect(within(thread('Sarah Kelly')).getByText('See you at 19:00!')).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Conversations' });
    const open = within(list)
      .getAllByRole('link')
      .find((row) => row.getAttribute('aria-current') === 'page');
    expect(open?.getAttribute('href')).toBe('/messages');
    expect(open?.getAttribute('aria-label')).toContain('select again to close it');
    const others = within(list)
      .getAllByRole('link')
      .filter((row) => row !== open)
      .map((row) => row.getAttribute('href'));
    expect(others.every((href) => href?.startsWith('/messages/'))).toBe(true);
    expect(screen.getByRole('link', { name: 'Close chat' }).getAttribute('href')).toBe('/messages');
  });

  it('gives each empty tab an icon, a title, a line and a way forward', () => {
    renderMessages();
    act(() => {
      useMessagesStore.setState({
        conversations: useMessagesStore
          .getState()
          .conversations.filter((entry) => entry.kind !== 'group' && !entry.request)
          .map((entry) => ({
            ...entry,
            isArchived: false,
            unread: 0,
            isMarkedUnread: false,
            isNewPartner: false,
          })),
      });
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Unread' }));
    expect(screen.getByRole('heading', { name: 'You’re all caught up' })).toBeTruthy();
    expect(screen.getByText('New messages from partners and groups show here.')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Groups' }));
    expect(screen.getByRole('heading', { name: 'No group chats yet' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Find a group' }).getAttribute('href')).toBe('/groups');

    fireEvent.click(screen.getByRole('radio', { name: 'Archived' }));
    const archived = screen.getByRole('heading', { name: 'No archived conversations' });
    expect(archived.closest('section')?.className).toContain('justify-center');
    expect(archived.closest('section')?.className).toContain('items-center');
  });

  it('says so when every conversation is archived, and goes to Archived', () => {
    renderMessages();
    act(() => {
      useMessagesStore.setState({
        conversations: useMessagesStore
          .getState()
          .conversations.map((entry) => ({ ...entry, isArchived: true })),
      });
    });
    expect(
      screen.getByRole('heading', { name: 'All your conversations are archived' }),
    ).toBeTruthy();
    expect(screen.queryByText('You’re all caught up')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'See archived' }));
    expect(screen.getByRole('radio', { name: /^Archived/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('filters to unread conversations and groups', () => {
    renderMessages();
    fireEvent.click(screen.getByRole('radio', { name: 'Unread, 2 unread conversations' }));
    const unread = within(screen.getByRole('list', { name: 'Conversations' })).getAllByRole('link');
    expect(unread.map((row) => row.getAttribute('href'))).toEqual([
      '/messages/final-frca-sep-2027',
      '/messages/grace',
    ]);
    fireEvent.click(screen.getByRole('radio', { name: 'Groups, 1 unread conversation' }));
    expect(
      within(screen.getByRole('list', { name: 'Conversations' })).getAllByRole('link'),
    ).toHaveLength(1);
  });

  it('finds a message by its words, the match in bold', () => {
    renderMessages();
    fireEvent.change(screen.getByLabelText('Search conversations and messages'), {
      target: { value: 'anticoag' },
    });
    expect(screen.getByText('Messages · 1')).toBeTruthy();
    expect(screen.getByText('anticoag').tagName).toBe('MARK');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('list', { name: 'Conversations' })).toBeTruthy();
  });

  it('sends with Enter, then shows Delivered and Seen', () => {
    vi.useFakeTimers();
    renderMessages({ conversationId: 'sarah' });
    const box = screen.getByLabelText('Message to Sarah Kelly');
    fireEvent.change(box, { target: { value: 'On my way!' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(within(thread('Sarah Kelly')).getByText('On my way!')).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe('');
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(within(thread('Sarah Kelly')).getByText('Delivered')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(within(thread('Sarah Kelly')).getAllByText('Seen').length).toBeGreaterThan(2);
  });

  it('keeps a new line with Shift + Enter and never sends an empty message', () => {
    renderMessages({ conversationId: 'sarah' });
    const box = screen.getByLabelText('Message to Sarah Kelly');
    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('accepts a session invitation', () => {
    useMessagesStore.setState({ seed: 'invite', conversations: withInvite(SAMPLE_CONVERSATIONS) });
    renderMessages({ conversationId: 'chidi', preview: 'invite' });
    expect(screen.getByText('1 new message')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    const card = screen.getByRole('article', { name: /Mock exam \(90 min\)/ });
    expect(within(card).getByText('Confirmed')).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Add to calendar' })).toBeTruthy();
    expect(screen.getByText(/You accepted this session ·/)).toBeTruthy();
    expect(lastToast()).toMatchObject({
      title: 'Session confirmed',
      description:
        'Mock exam (90 min) with Chidi Okafor · Sun 6 Dec, 2:00 PM. Added to your calendar.',
    });
  });

  it('archives from the conversation menu, with Undo', async () => {
    renderMessages({ conversationId: 'sarah' });
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Archive conversation' }));
    expect(lastToast().title).toBe('Conversation archived');
    expect(
      screen.getByText('This conversation is archived. Sending a message moves it back to All.'),
    ).toBeTruthy();
    act(() => lastToast().action?.onClick());
    expect(screen.queryByText(/This conversation is archived/)).toBeNull();
  });

  it('blocks from a centred popup and swaps the composer for Unblock', async () => {
    renderMessages({ conversationId: 'sarah' });
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Block Sarah Kelly' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(isCentred(dialog)).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Block' }));
    expect(
      await screen.findByText('You blocked Sarah Kelly. You can’t message each other.'),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Message to Sarah Kelly')).toBeNull();
    expect(lastToast().title).toBe('Sarah Kelly blocked');
    fireEvent.click(screen.getByRole('button', { name: 'Unblock' }));
    expect(screen.getByLabelText('Message to Sarah Kelly')).toBeTruthy();
  });

  it('reports a message, asking for details when it is something else', async () => {
    renderMessages({ conversationId: 'ben' });
    const actions = screen.getAllByRole('button', { name: 'Actions for this message' });
    fireEvent.click(actions.at(-1)!);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Report message' }));
    const dialog = await screen.findByRole('dialog', { name: 'Report this message' });
    expect(within(dialog).getByText(/RCoA login/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(within(dialog).getByText('Choose what’s wrong with it.')).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText('Something else'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(within(dialog).getByText('Tell us what’s wrong with it.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Tell us what’s wrong'), {
      target: { value: 'Asking for my login' },
    });
    fireEvent.click(within(dialog).getByLabelText('Also block Ben Turner'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(lastToast().title).toBe('Report sent'));
    expect(lastToast().description).toContain('Ben Turner is blocked');
  });

  it('deletes a message for me, with Undo', async () => {
    renderMessages({ conversationId: 'ben' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Actions for this message' })[0]!);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete for me' }));
    expect(screen.queryByText('Thanks for the ICM session!')).toBeNull();
    expect(lastToast().description).toBe('Removed for you only. Ben Turner can still see it.');
    act(() => lastToast().action?.onClick());
    expect(screen.getByText('Thanks for the ICM session!')).toBeTruthy();
  });

  it('starts a conversation from New message', async () => {
    renderMessages();
    fireEvent.click(screen.getAllByRole('button', { name: 'New message' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'New message' });
    expect(isCentred(dialog)).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start conversation' }));
    expect(within(dialog).getByText('Choose a partner or group first.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Grace Eze/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start conversation' }));
    expect(push).toHaveBeenCalledWith('/messages/grace');
  });

  it('greets a new partner with conversation starters', () => {
    renderMessages({ conversationId: 'grace' });
    expect(screen.getByRole('heading', { name: 'You’re connected with Grace Eze' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hi Grace! When are you usually free?' }));
    expect((screen.getByLabelText('Message to Grace Eze') as HTMLTextAreaElement).value).toBe(
      'Hi Grace! When are you usually free?',
    );
  });

  it('shows group info with its members in a centred popup', async () => {
    renderMessages({ conversationId: 'final-frca-sep-2027' });
    expect(screen.getByText('2 new messages')).toBeTruthy();
    const thread = screen.getByRole('region', { name: 'Conversation with Final FRCA, Sep 2027' });
    // Group info is in ⋯, and the group's name opens it too.
    fireEvent.click(within(thread).getAllByRole('button', { name: 'Conversation options' })[0]!);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Group info' }));
    const dialog = await screen.findByRole('dialog', { name: 'Final FRCA, Sep 2027' });
    expect(isCentred(dialog)).toBe(true);
    expect(within(dialog).getByText('Moderator')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Mute this group' }));
    expect(lastToast().title).toBe('Notifications muted');
  });

  it('retries after the messages could not load', async () => {
    useMessagesStore.setState({ seed: 'error' });
    renderMessages({ preview: 'error' });
    expect(screen.getByRole('heading', { name: 'We couldn’t load your messages' })).toBeTruthy();
    expect(screen.getByText('Error reference: 2MK7-15')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('status', { name: 'Loading conversations' })).toBeTruthy();
    expect(
      await screen.findByRole('list', { name: 'Conversations' }, { timeout: 2000 }),
    ).toBeTruthy();
  });

  it('points to Find partners when there are no conversations', () => {
    renderMessages({ preview: 'empty' });
    expect(screen.getByRole('heading', { name: 'No conversations yet' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Find partners' }).getAttribute('href')).toBe(
      '/partners',
    );
  });
});

describe('Messages on phones', () => {
  beforeEach(() => {
    globalThis.__mediaMatches = false;
  });

  it('shows only the list at /messages, with New message floating', () => {
    renderMessages();
    expect(screen.getByRole('list', { name: 'Conversations' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Conversation with/ })).toBeNull();
    expect(screen.getByPlaceholderText('Search messages')).toBeTruthy();
  });

  it('opens message actions in a centred popup on a long press', async () => {
    renderMessages({ conversationId: 'ben' });
    fireEvent.contextMenu(screen.getByText(/Can you share your RCoA login/, { selector: 'p' }));
    const dialog = await screen.findByRole('dialog', { name: 'Message from Ben Turner' });
    expect(isCentred(dialog)).toBe(true);
    expect(within(dialog).getByRole('button', { name: 'Copy' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Report message' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Delete for me' })).toBeTruthy();
  });

  it('opens a conversation full-screen: its name and ⋯ in the top bar, status underneath', () => {
    renderMessages({ conversationId: 'sarah' });
    expect(screen.queryByRole('list', { name: 'Conversations' })).toBeNull();
    expect(screen.getByText('Online · Pharmacology practice today at 7:00 PM')).toBeTruthy();
    const header = usePageHeaderStore.getState().header;
    expect(header).toMatchObject({ title: 'Sarah Kelly', backHref: '/messages', hasTabBar: false });
    expect(header?.trailing).toBeTruthy();
  });
});
