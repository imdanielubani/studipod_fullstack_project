import { create } from 'zustand';

import type {
  Attachment,
  ConversationsPage,
  MessageMention,
  MessagesPage,
  MessageView,
  StoryReplyView,
} from '../api';

import {
  clockTime,
  ME,
  SAMPLE_CONVERSATIONS,
  type Conversation,
  type DeliveryStatus,
  type MessagesPreview,
  type QuotedItem,
  type Reaction,
  type ThreadItem,
} from './sample-messages';

import { mentionsName } from './mentions';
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
  /**
   * Live: edits, deletes for everyone and reactions sent but not yet answered, by message id.
   * They stay on screen over any answer that arrives meanwhile.
   */
  heldChanges: Readonly<Record<string, TextChange>>;
};

/** What a change sets on a text message until the API answers. */
export type TextChange = Partial<
  Pick<Extract<ThreadItem, { kind: 'text' }>, 'text' | 'isEdited' | 'isDeleted' | 'reactions'>
>;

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
  /** `file`: a photo or PDF, shown from this device while it uploads. */
  send: (
    id: string,
    text: string,
    options: {
      isOffline: boolean;
      replyTo?: QuotedItem;
      file?: File;
      /** Group chats: the people it names, highlighted while it sends. */
      mentions?: readonly MessageMention[];
      /** A reply to a partner's story: its preview shows above the words. */
      story?: StoryReplyView;
    },
  ) => string;
  /** Live: you accepted a message request; both of you can write. */
  acceptRequest: (id: string) => void;
  /** Your message's new text ("Edited" shows by it). */
  editMessage: (id: string, messageId: string, text: string) => void;
  /** Your message, deleted for both of you: a note shows instead. */
  deleteForEveryone: (id: string, messageId: string) => void;
  /** Your one reaction on a message; null takes it away. */
  setReaction: (id: string, messageId: string, emoji: string | null) => void;
  /** Live: keeps a change on screen until the API answers; returns it, to let it go. */
  holdChange: (messageId: string, change: TextChange) => TextChange;
  /** Live: the API answered; only this change goes (a newer one on the message stays). */
  releaseChange: (messageId: string, change: TextChange) => void;
  /** Live: puts a message back as it was (the API refused a change). */
  replaceItem: (id: string, item: ThreadItem) => void;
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

/** A photo or PDF being sent, shown from this device until the API has it. */
function localAttachment(file: File): Attachment {
  const kind = file.type === 'application/pdf' ? 'pdf' : 'image';
  return {
    kind,
    name: file.name || (kind === 'pdf' ? 'document.pdf' : 'photo'),
    contentType: file.type,
    sizeBytes: file.size,
    width: null,
    height: null,
    url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null,
    downloadUrl: null,
    urlExpiresAt: null,
  };
}

/** How long "… is typing" stays after the last typing event (they arrive every 2 s at most). */
export const TYPING_SHOWN_MS = 4_000;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** A message's reactions with yours changed to `emoji` (or taken away with null). */
export function withMyReaction(
  reactions: readonly Reaction[],
  emoji: string | null,
): readonly Reaction[] {
  const without = reactions.flatMap((reaction) =>
    reaction.isMine
      ? reaction.count > 1
        ? [{ ...reaction, count: reaction.count - 1, isMine: false }]
        : []
      : [reaction],
  );
  if (emoji === null) return without;
  const existing = without.find((reaction) => reaction.emoji === emoji);
  if (existing) {
    return without.map((reaction) =>
      reaction.emoji === emoji
        ? { ...reaction, count: reaction.count + 1, isMine: true }
        : reaction,
    );
  }
  return [...without, { emoji, count: 1, isMine: true }];
}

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

/** Changes still waiting for the API, laid over the messages it sent. */
function withHeld(items: ThreadItem[], held: Readonly<Record<string, TextChange>>): ThreadItem[] {
  if (Object.keys(held).length === 0) return items;
  return items.map((item) => {
    const change = item.kind === 'text' ? held[item.id] : undefined;
    return change && item.kind === 'text' ? { ...item, ...change } : item;
  });
}

/** Live: the list's last message follows a change to it. */
function summaryAfter(
  conversation: Conversation,
  items: readonly ThreadItem[],
  messageId: string,
): Pick<Conversation, 'summary'> | Record<string, never> {
  if (conversation.summary === undefined) return {};
  const last = [...items].reverse().find((item) => item.kind === 'text');
  if (last?.kind !== 'text' || last.id !== messageId) return {};
  return {
    summary: {
      text: last.isDeleted ? null : last.text,
      fromMe: last.from === ME,
      ...(last.isDeleted ? { isDeleted: true } : {}),
    },
  };
}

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
    heldChanges: {},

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
        const items = withHeld(
          mapMessages(
            shown,
            conversation.items.filter((item) => !hidden.has(item.id)),
            conversation.personId ?? '',
          ),
          get().heldChanges,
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
        items: withHeld(
          prependMessages(shown, conversation.items, conversation.personId ?? ''),
          get().heldChanges,
        ),
      }));
    },

    holdChange: (messageId, change) => {
      set((state) => ({
        heldChanges: {
          ...state.heldChanges,
          [messageId]: change,
        },
      }));
      return change;
    },

    releaseChange: (messageId, change) =>
      set((state) => {
        if (state.heldChanges[messageId] !== change) return state;
        const { [messageId]: _released, ...rest } = state.heldChanges;
        return { heldChanges: rest };
      }),

    replaceItem: (id, item) =>
      update(id, (conversation) => ({
        ...conversation,
        items: conversation.items.map((entry) => (entry.id === item.id ? item : entry)),
      })),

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
        summary: {
          text: message.text,
          fromMe: true,
          ...(message.attachment
            ? { attachment: { kind: message.attachment.kind, name: message.attachment.name } }
            : {}),
        },
        items: conversation.items.map((item) => {
          if (item.id !== localId || item.kind !== 'text') return item;
          // The API's signed link replaces the preview made on this device.
          if (item.attachment?.url?.startsWith('blob:')) URL.revokeObjectURL(item.attachment.url);
          const { file: _sent, ...rest } = item;
          return {
            ...rest,
            id: message.id,
            isPending: false,
            status: message.status ?? 'sent',
            at: Date.parse(message.at),
            ...(message.attachment ? { attachment: message.attachment } : {}),
            ...(message.mentions && message.mentions.length > 0
              ? { mentions: message.mentions }
              : {}),
          };
        }),
      })),

    acceptRequest: (id) =>
      update(id, (conversation) => ({
        ...conversation,
        request: null,
        cantMessage:
          conversation.cantMessage === 'requestPending' ? null : conversation.cantMessage,
      })),

    open: (id) =>
      update(id, (conversation) =>
        conversation.unread === 0 && !conversation.isMarkedUnread && conversation.hasOpened
          ? conversation
          : { ...conversation, unread: 0, isMarkedUnread: false, hasOpened: true },
      ),

    send: (id, text, { isOffline, replyTo, file, mentions, story }) => {
      const messageId = newId('m');
      const attachment = file ? localAttachment(file) : null;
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
            ...(replyTo ? { replyTo } : {}),
            ...(mentions && mentions.length > 0 ? { mentions } : {}),
            ...(story ? { story } : {}),
            ...(attachment && file ? { attachment, file } : {}),
            ...(get().mode === 'live' ? { isPending: !isOffline } : {}),
          },
        ],
        ...(get().mode === 'live'
          ? {
              summary: {
                text,
                fromMe: true,
                ...(attachment
                  ? { attachment: { kind: attachment.kind, name: attachment.name } }
                  : {}),
                ...(story ? { isStoryReply: true } : {}),
              },
            }
          : {}),
      }));
      return messageId;
    },

    editMessage: (id, messageId, text) =>
      update(id, (conversation) => {
        const items = conversation.items.map((item) =>
          item.id === messageId && item.kind === 'text'
            ? {
                ...item,
                text,
                isEdited: true,
                // A mention stays only while its "@Full Name" is still written.
                ...(item.mentions
                  ? { mentions: item.mentions.filter((entry) => mentionsName(text, entry.name)) }
                  : {}),
              }
            : item,
        );
        return { ...conversation, items, ...summaryAfter(conversation, items, messageId) };
      }),

    deleteForEveryone: (id, messageId) =>
      update(id, (conversation) => {
        const items = conversation.items.map((item) => {
          if (item.kind !== 'text') return item;
          if (item.id === messageId) {
            const { reactions: _reactions, isEdited: _isEdited, ...rest } = item;
            return { ...rest, text: '', isDeleted: true };
          }
          // Replies quoting it no longer show its words.
          return item.replyTo?.id === messageId
            ? { ...item, replyTo: { ...item.replyTo, text: null, isDeleted: true } }
            : item;
        });
        return { ...conversation, items, ...summaryAfter(conversation, items, messageId) };
      }),

    setReaction: (id, messageId, emoji) =>
      update(id, (conversation) => ({
        ...conversation,
        items: conversation.items.map((item) => {
          if (item.id !== messageId || item.kind !== 'text') return item;
          const reactions = withMyReaction(item.reactions ?? [], emoji);
          if (reactions.length > 0) return { ...item, reactions };
          const { reactions: _reactions, ...rest } = item;
          return rest;
        }),
      })),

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
