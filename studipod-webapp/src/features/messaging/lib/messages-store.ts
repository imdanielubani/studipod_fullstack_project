import { create } from 'zustand';

import {
  clockTime,
  ME,
  SAMPLE_CONVERSATIONS,
  type Conversation,
  type DeliveryStatus,
  type MessagesPreview,
  type ThreadItem,
} from './sample-messages';

/**
 * Messages kept in memory for the UI (nothing is sent anywhere). Shared by /messages and
 * /messages/[conversationId], so moving between conversations keeps what was written, and
 * a reload starts again from the sample account.
 */
type MessagesState = {
  conversations: readonly Conversation[];
  /** Newer activity sorts first; each change takes the next number. */
  clock: number;
  /** The `?preview=` the conversations were started from; null until the page opens. */
  seed: MessagesPreview | null;
};

type MessagesActions = {
  reset: (seed: MessagesPreview, conversations: readonly Conversation[]) => void;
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

  /** Moves a conversation to the top, stamped with the current time. */
  const touch = (conversation: Conversation, clock: number): Conversation => ({
    ...conversation,
    updatedAt: clock,
    timeLabel: clockTime(),
  });

  return {
    conversations: SAMPLE_CONVERSATIONS,
    clock: FIRST_CLOCK,
    seed: null,

    reset: (seed, conversations) => set({ seed, conversations, clock: FIRST_CLOCK }),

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
          ...withToday(conversation.items),
          {
            kind: 'text',
            id: messageId,
            from: ME,
            text,
            time: clockTime(),
            status: isOffline ? 'failed' : 'sent',
          },
        ],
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
              ...withToday(conversation.items),
              { kind: 'system', id: newId('n'), text: note, tone: 'neutral' },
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
        items: [...withToday(conversation.items), { kind: 'system', id: newId('n'), text, tone }],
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
