import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { LONG_PRESS_MS } from '@/features/messaging/hooks/use-long-press';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import {
  filterCounts,
  presenceOf,
  type Conversation,
} from '@/features/messaging/lib/message-model';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
// The chats here are seeded into the Messages store; loading them from the API is
// messages-live.test.tsx's job.
vi.mock('@/features/messaging/components/messages-sync', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  MessagesSync: () => null,
}));

vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const push = vi.fn();
let route: { conversationId?: string } = {};
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => (route.conversationId ? `/messages/${route.conversationId}` : '/messages'),
  useParams: () => (route.conversationId ? { conversationId: route.conversationId } : {}),
  useSearchParams: () => new URLSearchParams(),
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

const withChanges = (changes: Record<string, Partial<Conversation>>): Conversation[] =>
  SAMPLE_CONVERSATIONS.map((entry) => ({ ...entry, ...changes[entry.id] }));

const row = (id: string) =>
  document.querySelector<HTMLElement>(`[data-conversation-id="${id}"]`) as HTMLElement;

const touch = (
  type: 'pointerDown' | 'pointerMove' | 'pointerUp',
  target: HTMLElement,
  x = 10,
  y = 10,
) => fireEvent[type](target, { pointerType: 'touch', isPrimary: true, clientX: x, clientY: y });

/** A finger held on the row for the hold time, then lifted; returns whether its click went through. */
function holdRow(id: string): boolean {
  const target = row(id);
  touch('pointerDown', target);
  act(() => {
    vi.advanceTimersByTime(LONG_PRESS_MS);
  });
  touch('pointerUp', target);
  const click = createEvent.click(target);
  fireEvent(target, click);
  return !click.defaultPrevented;
}

beforeEach(() => {
  registerSampleMessagePeople();
  notifySuccess.mockClear();
  push.mockClear();
  useMessagesStore.setState({
    seed: 'live',
    liveStatus: 'ready',
    conversations: SAMPLE_CONVERSATIONS,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('filter counts', () => {
  it('counts unread conversations for All, Unread, Groups and Archived', () => {
    expect(filterCounts(SAMPLE_CONVERSATIONS)).toEqual({
      all: 2,
      unread: 2,
      groups: 1,
      archived: 0,
    });
    const archived = withChanges({ chidi: { isArchived: true, unread: 3 } });
    expect(filterCounts(archived)).toEqual({ all: 2, unread: 2, groups: 1, archived: 1 });
  });
});

describe('the filter tabs', { timeout: 20_000 }, () => {
  it('badges each filter with its unread count and hides a count of 0', () => {
    globalThis.__mediaMatches = false;
    renderMessages();
    expect(screen.getByRole('radio', { name: 'All, 2 unread conversations' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Unread, 2 unread conversations' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Groups, 1 unread conversation' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Archived' })).toBeTruthy();
    expect(document.querySelector('[data-filter-count="archived"]')).toBeNull();
    expect(document.querySelector('[data-filter-count="unread"]')?.textContent).toBe('2');
  });

  it('updates as messages arrive and are read', () => {
    globalThis.__mediaMatches = false;
    renderMessages();
    act(() => {
      useMessagesStore.setState({
        conversations: withChanges({ chidi: { unread: 4 }, ben: { isArchived: true, unread: 1 } }),
      });
    });
    expect(screen.getByRole('radio', { name: 'Unread, 3 unread conversations' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Archived, 1 unread conversation' })).toBeTruthy();
    act(() => {
      useMessagesStore.getState().open('chidi');
      useMessagesStore.getState().open('grace');
    });
    expect(screen.getByRole('radio', { name: 'Unread, 1 unread conversation' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Groups, 1 unread conversation' })).toBeTruthy();
  });

  it('shows the counts on tablet and desktop too', () => {
    renderMessages();
    // Sarah's conversation opens beside the list; the two unread ones stay unread.
    expect(screen.getByRole('radio', { name: 'All, 2 unread conversations' })).toBeTruthy();
    expect(document.querySelector('[data-filter-count="groups"]')?.textContent).toBe('1');
  });
});

describe('online status on avatars', { timeout: 20_000 }, () => {
  it('shows online and offline dots for people, none for groups', () => {
    globalThis.__mediaMatches = false;
    renderMessages();
    expect(row('sarah').querySelector('[data-presence]')?.getAttribute('data-presence')).toBe(
      'online',
    );
    expect(row('ben').querySelector('[data-presence]')?.getAttribute('data-presence')).toBe(
      'offline',
    );
    expect(row('final-frca-sep-2027').querySelector('[data-presence]')).toBeNull();
  });

  it('hides the dot once either person is blocked', () => {
    const blocked = withChanges({ sarah: { isBlocked: true } });
    expect(presenceOf(blocked.find((entry) => entry.id === 'sarah')!)).toBeNull();
    // Seeded already, so the frame keeps this state.
    useMessagesStore.setState({ seed: 'live', conversations: blocked });
    globalThis.__mediaMatches = false;
    renderMessages();
    expect(row('sarah').querySelector('[data-presence]')).toBeNull();
  });

  it('puts the dot by the thread header and the phone status line', () => {
    renderMessages({ conversationId: 'sarah' });
    const header = screen.getByRole('region', { name: 'Conversation with Sarah Kelly' });
    expect(header.querySelectorAll('[data-presence="online"]').length).toBe(2);
  });

  it('marks someone offline in the phone status line', () => {
    globalThis.__mediaMatches = false;
    renderMessages({ conversationId: 'ben' });
    expect(document.querySelector('p [data-presence="offline"]')).toBeTruthy();
  });
});

describe('press and hold a conversation', { timeout: 20_000 }, () => {
  beforeEach(() => {
    globalThis.__mediaMatches = false;
    globalThis.__touchScreen = true;
  });

  it('opens the conversation actions in a centred popup instead of the chat', async () => {
    vi.useFakeTimers();
    renderMessages();
    expect(holdRow('ben')).toBe(false);
    const dialog = screen.getByRole('dialog', { name: 'Ben Turner' });
    expect(dialog.className).toContain('m-auto');
    const actions = within(dialog)
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(actions).toEqual([
      '',
      'View profile',
      'Book a session',
      'Mute notifications',
      'Mark as unread',
      'Archive conversation',
      'Block Ben Turner',
      'Report Ben Turner',
    ]);
  });

  it('offers the group actions for a group chat', () => {
    vi.useFakeTimers();
    renderMessages();
    holdRow('final-frca-sep-2027');
    const dialog = screen.getByRole('dialog', { name: 'Final FRCA, Sep 2027' });
    expect(within(dialog).getByRole('button', { name: 'Group info' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Archive group' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Block/ })).toBeNull();
  });

  it('runs a chosen action once the popup has gone', async () => {
    vi.useFakeTimers();
    renderMessages();
    holdRow('ben');
    const dialog = screen.getByRole('dialog', { name: 'Ben Turner' });
    vi.useRealTimers();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mute notifications' }));
    await vi.waitFor(() =>
      expect(useMessagesStore.getState().conversations.find((c) => c.id === 'ben')?.isMuted).toBe(
        true,
      ),
    );
    expect(notifySuccess).toHaveBeenCalled();
  });

  it('lets a short tap open the chat', () => {
    vi.useFakeTimers();
    renderMessages();
    const target = row('ben');
    touch('pointerDown', target);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS - 200);
    });
    touch('pointerUp', target);
    const click = createEvent.click(target);
    fireEvent(target, click);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS);
    });
    expect(screen.queryByRole('dialog', { name: 'Ben Turner' })).toBeNull();
    // Only the hold cancels the link: a tap is left to open it.
    expect(click.defaultPrevented).toBe(false);
  });

  it('never opens while the list scrolls', () => {
    vi.useFakeTimers();
    renderMessages();
    const target = row('ben');
    touch('pointerDown', target, 10, 100);
    touch('pointerMove', target, 10, 60);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    });
    expect(screen.queryByRole('dialog', { name: 'Ben Turner' })).toBeNull();
  });

  it('keeps the browser menu away during a hold, and a mouse never holds', () => {
    vi.useFakeTimers();
    renderMessages();
    const target = row('ben');
    touch('pointerDown', target);
    const menu = createEvent.contextMenu(target);
    fireEvent(target, menu);
    expect(menu.defaultPrevented).toBe(true);
    touch('pointerUp', target);

    fireEvent.pointerDown(target, { pointerType: 'mouse', isPrimary: true });
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    });
    expect(screen.queryByRole('dialog', { name: 'Ben Turner' })).toBeNull();
  });
});

describe('the on-screen keyboard in Messages', { timeout: 20_000 }, () => {
  const composer = () => screen.getByLabelText('Message to Sarah Kelly') as HTMLTextAreaElement;

  it('never focuses the composer when a chat opens on a touch screen', () => {
    globalThis.__mediaMatches = false;
    globalThis.__touchScreen = true;
    renderMessages({ conversationId: 'sarah' });
    expect(document.activeElement).not.toBe(composer());
  });

  it('keeps the keyboard up after sending when it was already up', () => {
    globalThis.__mediaMatches = false;
    globalThis.__touchScreen = true;
    renderMessages({ conversationId: 'sarah' });
    const box = composer();
    box.focus();
    fireEvent.change(box, { target: { value: 'On my way!' } });
    const send = screen.getByRole('button', { name: 'Send' });
    const press = createEvent.mouseDown(send);
    fireEvent(send, press);
    // Pressing Send doesn't take focus from the box, so the keyboard stays.
    expect(press.defaultPrevented).toBe(true);
    fireEvent.click(send);
    expect(screen.getByText('On my way!')).toBeTruthy();
    expect(document.activeElement).toBe(box);
  });

  it('leaves the keyboard down after a reply is chosen on a touch screen', async () => {
    globalThis.__mediaMatches = false;
    globalThis.__touchScreen = true;
    renderMessages({ conversationId: 'sarah' });
    fireEvent.contextMenu(screen.getByText('See you at 19:00!', { selector: 'p' }));
    const dialog = await screen.findByRole('dialog', { name: /Sarah Kelly/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reply' }));
    expect(await screen.findByText('Replying to Sarah Kelly')).toBeTruthy();
    expect(document.activeElement).not.toBe(composer());
  });

  it('puts the cursor in the composer after Reply with a mouse and keyboard', async () => {
    renderMessages({ conversationId: 'sarah' });
    const bubble = screen.getByText('See you at 19:00!', { selector: 'p' });
    const message = bubble.closest<HTMLElement>('[data-message-id]')!;
    fireEvent.click(within(message).getByRole('button', { name: 'Actions for this message' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reply' }));
    expect(document.activeElement).toBe(composer());
  });

  it('opens New message without focusing its search on a touch screen', async () => {
    globalThis.__touchScreen = true;
    renderMessages();
    fireEvent.click(screen.getAllByRole('button', { name: 'New message' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'New message' });
    expect(document.activeElement).toBe(dialog);
  });
});

describe('the pinned composer on phones', { timeout: 20_000 }, () => {
  it('keeps room for all of it, so a reply bar never covers the newest messages', async () => {
    globalThis.__mediaMatches = false;
    let height = 64;
    let resized: (() => void) | null = null;
    const offsetHeight = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockImplementation(function offsetHeightOf(this: HTMLElement) {
        return this.tagName === 'FORM' ? height : 0;
      });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      renderMessages({ conversationId: 'sarah' });
      const room = () => document.querySelector<HTMLElement>('[data-composer-room]');
      expect(room()?.style.height).toBe('64px');
      fireEvent.contextMenu(screen.getByText('See you at 19:00!', { selector: 'p' }));
      const dialog = await screen.findByRole('dialog', { name: /Sarah Kelly/ });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Reply' }));
      await screen.findByText('Replying to Sarah Kelly');
      height = 124;
      act(() => resized?.());
      expect(room()?.style.height).toBe('124px');
    } finally {
      offsetHeight.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});

describe('New message on the phone list', { timeout: 20_000 }, () => {
  it('leaves room under the list so the floating button never covers the last conversation', () => {
    globalThis.__mediaMatches = false;
    renderMessages();
    const room = document.querySelector('[data-new-message-room]');
    expect(room).not.toBeNull();
    // The room comes after the list, at the end of the page.
    const list = screen.getByRole('list', { name: 'Conversations' });
    expect(list.compareDocumentPosition(room!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('press and hold a message on a touch tablet', { timeout: 20_000 }, () => {
  /** A finger held on a message's bubble for the hold time, then lifted. */
  function holdMessage(text: string) {
    const bubble = screen.getByText(text, { selector: 'p' });
    touch('pointerDown', bubble);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS);
    });
    touch('pointerUp', bubble);
  }

  it('opens the message actions in the centred popup (the ⋯ only shows on hover)', () => {
    globalThis.__touchScreen = true;
    vi.useFakeTimers();
    renderMessages({ conversationId: 'sarah' });
    holdMessage('See you at 19:00!');
    const dialog = screen.getByRole('dialog', { name: 'Message from Sarah Kelly' });
    expect(within(dialog).getByRole('button', { name: 'Reply' })).toBeTruthy();
  });

  it('leaves a mouse with the ⋯ menu: a right click keeps the browser menu', () => {
    renderMessages({ conversationId: 'sarah' });
    const bubble = screen.getByText('See you at 19:00!', { selector: 'p' });
    const menu = createEvent.contextMenu(bubble);
    fireEvent(bubble, menu);
    expect(menu.defaultPrevented).toBe(false);
    expect(screen.queryByRole('dialog', { name: 'Message from Sarah Kelly' })).toBeNull();
  });
});
