import { create } from 'zustand';

import type { ConversationsPage, MessagesPage, MessageView } from '../api';

import {
  clockTime,
  ME,
  SAMPLE_CONVERSATIONS,
  type Conversation,
  type DeliveryStatus,
  type MessagesPreview,
  type ThreadItem,
} from './sample-messages';

import { mapConversations, mapMessages, prependMessages } from './message-mapper';

/**
 * Messages shared by /messages and /messages/[conversationId], so moving between
 * conversations keeps what was written.
 *
 * Sample (`mode` "sample"): the built-in account kept in memory; a reload starts again.
 * Live (`mode` "live"): conversations and messages from the API (see MessagesSync). Each
 * change shows at once; the live actions send it to the API and the next answer replaces
 * the screen's copy. A `?preview=` always shows the sample.
 */
export type LiveStatus = 'loading' | 'ready' | 'error';

type MessagesState = {
  mode: 'sample' | 'live';
  conversations: readonly Conversation[];
  /** Newer activity sorts first; each change takes the next number. */
  clock: number;
  /** What the conversations were started from: a `?preview=`, or "live"; null at first. */
  seed: MessagesPreview | 'live' | null;
  liveStatus: LiveStatus;
  /** Live: you can read but not send until then. */
  restriction: { until: string } | null;
  /** Live: conversations with unread messages (the Messages badge); null with the sample. */
  unreadTotal: number | null;
  /** Live: messages deleted for you here; kept out of the API's answers while Undo shows. */
  hiddenIds: readonly string[];
};

type MessagesActions = {
  reset: (seed: MessagesPreview, conversations: readonly Conversation[]) => void;
  /** Switches to the API's conversations (they arrive through hydrateList). */
  startLive: () => void;
  hydrateList: (page: ConversationsPage, blockedIds: ReadonlySet<string>) => void;
  hydrateThread: (id: string, page: MessagesPage) => void;
  /** Live: an older page of messages, from "Load older messages". */
  prependOlder: (id: string, page: MessagesPage) => void;
  setLiveStatus: (status: LiveStatus) => void;
  setUnreadTotal: (count: number) => void;
  setRestriction: (restriction: { until: string } | null) => void;
  /** Live: Delete for me (true) or its Undo (false), before the API is told. */
  setHidden: (messageId: string, isHidden: boolean) => void;
  /** Live: the other person is typing; "… is typing" shows until TYPING_SHOWN_MS pass quietly. */
  showTyping: (id: string) => void;
  /** Live: their message arrived (or they stopped): the dots go. */
  stopTyping: (id: string) => void;
  /** Live: the API stored a message written here; it takes the API's id and status. */
  confirmSent: (id: string, localId: string, message: MessageView) => void;
  open: (id: string) => void;
  send: (id: string, text: string, options: { isOffline: boolean }) => string;
  setStatus: (id: string, messageId: string, status: DeliveryStatus) => void;
  markUnread: (id: string) => void;
  setMuted: (id: string, isMuted: boolean) => void;
  setArchived: (id: string, isArchived: boolean) => void;
  setBlocked: (id: string, isBlocked: boolean, note?: string) => void;
  removeMessage: (id: string, messageId: string) => { item: ThreadItem; index: number } | null;
  restoreMessage: (id: string, item: ThreadItem, index: number) => void;
  addNote: (id: string, text: string, tone: 'success' | 'neutral') => void;
  answerInvite: (
    id: string,
    messageId: string,
    answer: 'confirmed' | 'declined',
    note: string,
  ) => void;
  addToCalendar: (id: string, messageId: string) => void;
  /** Leaving a group: it is no longer listed. */
  remove: (id: string) => void;
};

/** How long "… is typing" stays after the last typing event (they arrive every 2 s at most). */
export const TYPING_SHOWN_MS = 4_000;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Activity numbers above the sample's own (largest 1644), so new activity sorts first. */
const FIRST_CLOCK = 10_000;

let nextId = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(nextId += 1)}`;

const isToday = (items: readonly ThreadItem[]) => {
  const lastDate = [...items].reverse().find((item) => item.kind === 'date');
  return lastDate?.kind === 'date' && lastDate.label === 'Today';
};

/** Adds "Today" when the thread's last day is an earlier one. */
const withToday = (items: readonly ThreadItem[]): ThreadItem[] =>
  isToday(items)
    ? [...items]
    : [...items, { kind: 'date', id: newId('d'), label: 'Today', shortLabel: 'Today' }];

export const useMessagesStore = create<MessagesState & MessagesActions>((set, get) => {
  const update = (id: string, change: (conversation: Conversation) => Conversation) =>
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === id ? change(conversation) : conversation,
      ),
    }));

  /** The sample writes its own day dividers; live threads get theirs when drawn. */
  const daysFor = (items: readonly ThreadItem[]): readonly ThreadItem[] =>
    get().mode === 'live' ? items : withToday(items);

  /** Moves a conversation to the top, stamped with the current time. */
  const touch = (conversation: Conversation, clock: number): Conversation => ({
    ...conversation,
    // Live conversations sort by real times from the API.
    updatedAt: get().mode === 'live' ? Date.now() : clock,
    timeLabel: clockTime(),
  });

  return {
    mode: 'sample',
    conversations: SAMPLE_CONVERSATIONS,
    clock: FIRST_CLOCK,
    seed: null,
    liveStatus: 'loading',
    restriction: null,
    unreadTotal: null,
    hiddenIds: [],

    reset: (seed, conversations) =>
      set({ mode: 'sample', seed, conversations, clock: FIRST_CLOCK }),

    startLive: () => {
      if (get().mode === 'live') return;
      set({ mode: 'live', seed: 'live', conversations: [], liveStatus: 'loading' });
    },

    hydrateList: (page, blockedIds) =>
      set((state) => ({
        liveStatus: 'ready',
        restriction: page.restriction,
        unreadTotal: page.unreadTotal,
        conversations: mapConversations(page.items, state.conversations, blockedIds),
      })),

    hydrateThread: (id, page) => {
      const hidden = new Set(get().hiddenIds);
      const shown = page.items.filter((item) => !hidden.has(item.id));
      update(id, (conversation) => {
        const items = mapMessages(
          shown,
          conversation.items.filter((item) => !hidden.has(item.id)),
          conversation.personId ?? '',
        );
        // With older pages loaded, the newest page no longer says what's left before them.
        const hasLoadedOlder = items.some(
          (item) =>
            item.kind === 'text' &&
            !shown.some((view) => view.id === item.id) &&
            item.isPending !== true &&
            item.status !== 'failed',
        );
        return {
          ...conversation,
          hasOlder: hasLoadedOlder ? (conversation.hasOlder ?? false) : page.hasMore,
          isLoaded: true,
          items,
        };
      });
    },

    prependOlder: (id, page) => {
      const hidden = new Set(get().hiddenIds);
      const shown = page.items.filter((item) => !hidden.has(item.id));
      update(id, (conversation) => ({
        ...conversation,
        hasOlder: page.hasMore,
        items: prependMessages(shown, conversation.items, conversation.personId ?? ''),
      }));
    },

    setHidden: (messageId, isHidden) =>
      set((state) => ({
        hiddenIds: isHidden
          ? [...state.hiddenIds.filter((entry) => entry !== messageId), messageId]
          : state.hiddenIds.filter((entry) => entry !== messageId),
      })),

    showTyping: (id) => {
      const conversation = get().conversations.find((entry) => entry.id === id);
      if (!conversation?.personId || conversation.isBlocked) return;
      const personId = conversation.personId;
      clearTimeout(typingTimers.get(id));
      typingTimers.set(
        id,
        setTimeout(() => get().stopTyping(id), TYPING_SHOWN_MS),
      );
      if (conversation.typing !== personId) {
        update(id, (entry) => ({ ...entry, typing: personId }));
      }
    },

    stopTyping: (id) => {
      clearTimeout(typingTimers.get(id));
      typingTimers.delete(id);
      const conversation = get().conversations.find((entry) => entry.id === id);
      if (conversation?.typing) update(id, (entry) => ({ ...entry, typing: undefined }));
    },

    setLiveStatus: (liveStatus) => set({ liveStatus }),
    setUnreadTotal: (unreadTotal) => set({ unreadTotal }),
    setRestriction: (restriction) => set({ restriction }),

    confirmSent: (id, localId, message) =>
      update(id, (conversation) => ({
        ...conversation,
        summary: { text: message.text, fromMe: true },
        items: conversation.items.map((item) =>
          item.id === localId && item.kind === 'text'
            ? {
                ...item,
                id: message.id,
                isPending: false,
                status: message.status ?? 'sent',
                at: Date.parse(message.at),
              }
            : item,
        ),
      })),

    open: (id) =>
      update(id, (conversation) =>
        conversation.unread === 0 && !conversation.isMarkedUnread && conversation.hasOpened
          ? conversation
          : { ...conversation, unread: 0, isMarkedUnread: false, hasOpened: true },
      ),

    send: (id, text, { isOffline }) => {
      const messageId = newId('m');
      const clock = get().clock + 1;
      set({ clock });
      update(id, (conversation) => ({
        ...touch(conversation, clock),
        // Writing in an archived conversation brings it back to All.
        isArchived: false,
        isNewPartner: false,
        hasOpened: true,
        items: [
          ...daysFor(conversation.items),
          {
            kind: 'text',
            id: messageId,
            from: ME,
            text,
            time: clockTime(),
            status: isOffline ? 'failed' : 'sent',
            at: Date.now(),
            ...(get().mode === 'live' ? { isPending: !isOffline } : {}),
          },
        ],
        ...(get().mode === 'live' ? { summary: { text, fromMe: true } } : {}),
      }));
      return messageId;
    },

    setStatus: (id, messageId, status) =>
      update(id, (conversation) => ({
        ...conversation,
        items: conversation.items.map((item) =>
          item.id === messageId && item.kind === 'text' ? { ...item, status } : item,
        ),
      })),

    markUnread: (id) => update(id, (conversation) => ({ ...conversation, isMarkedUnread: true })),

    setMuted: (id, isMuted) => update(id, (conversation) => ({ ...conversation, isMuted })),

    setArchived: (id, isArchived) =>
      update(id, (conversation) => ({ ...conversation, isArchived })),

    setBlocked: (id, isBlocked, note) =>
      update(id, (conversation) => ({
        ...conversation,
        isBlocked,
        typing: isBlocked ? undefined : conversation.typing,
        items: note
          ? [
              ...daysFor(conversation.items),
              { kind: 'system', id: newId('n'), text: note, tone: 'neutral', at: Date.now() },
            ]
          : conversation.items,
      })),

    removeMessage: (id, messageId) => {
      const conversation = get().conversations.find((entry) => entry.id === id);
      const index = conversation?.items.findIndex((item) => item.id === messageId) ?? -1;
      const item = index >= 0 ? conversation?.items[index] : undefined;
      if (!item) return null;
      update(id, (entry) => ({
        ...entry,
        items: entry.items.filter((other) => other.id !== messageId),
      }));
      return { item, index };
    },

    restoreMessage: (id, item, index) =>
      update(id, (conversation) => {
        if (conversation.items.some((entry) => entry.id === item.id)) return conversation;
        const items = [...conversation.items];
        items.splice(Math.min(index, items.length), 0, item);
        return { ...conversation, items };
      }),

    addNote: (id, text, tone) =>
      update(id, (conversation) => ({
        ...conversation,
        items: [
          ...daysFor(conversation.items),
          { kind: 'system', id: newId('n'), text, tone, at: Date.now() },
        ],
      })),

    answerInvite: (id, messageId, answer, note) => {
      const clock = get().clock + 1;
      set({ clock });
      update(id, (conversation) => ({
        ...touch(conversation, clock),
        unread: 0,
        items: [
          ...conversation.items.map((item) =>
            item.id === messageId && item.kind === 'invite'
              ? { ...item, invite: { ...item.invite, status: answer } }
              : item,
          ),
          {
            kind: 'system',
            id: newId('n'),
            text: note,
            tone: answer === 'confirmed' ? 'success' : 'neutral',
          },
        ],
      }));
    },

    addToCalendar: (id, messageId) =>
      update(id, (conversation) => ({
        ...conversation,
        items: conversation.items.map((item) =>
          item.id === messageId && item.kind === 'invite'
            ? { ...item, invite: { ...item.invite, isInCalendar: true } }
            : item,
        ),
      })),

    remove: (id) =>
      set((state) => ({
        conversations: state.conversations.filter((conversation) => conversation.id !== id),
      })),
  };
});
