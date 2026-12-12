import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MessagesApi } from '@/features/messaging/api';
import { mapConversations, mapMessages } from '@/features/messaging/lib/message-mapper';
import { useMessagesStore, withMyReaction } from '@/features/messaging/lib/messages-store';
import { previewOf, ME, type Conversation } from '@/features/messaging/lib/sample-messages';
import {
  loadThread,
  oldestLoadedAt,
  REFRESH_MAX_REQUESTS,
} from '@/features/messaging/lib/thread-pages';

import { conversationView, messageView } from './message-fixtures';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 12, 10, minute)).toISOString();

describe('Reactions', () => {
  it('keeps one per person: a new one replaces yours, the same one takes it back', () => {
    const theirs = [{ emoji: '👍', count: 1, isMine: false }];
    expect(withMyReaction(theirs, '👍')).toEqual([{ emoji: '👍', count: 2, isMine: true }]);
    const both = withMyReaction(theirs, '❤️');
    expect(both).toEqual([
      { emoji: '👍', count: 1, isMine: false },
      { emoji: '❤️', count: 1, isMine: true },
    ]);
    expect(withMyReaction(both, '👍')).toEqual([{ emoji: '👍', count: 2, isMine: true }]);
    expect(withMyReaction([{ emoji: '👍', count: 2, isMine: true }], null)).toEqual([
      { emoji: '👍', count: 1, isMine: false },
    ]);
    expect(withMyReaction([{ emoji: '😂', count: 1, isMine: true }], null)).toEqual([]);
  });
});

describe('From the API', () => {
  it('maps edits, deletes for everyone, quotes and reactions', () => {
    const [edited, deleted, reply] = mapMessages(
      [
        messageView({ id: 'a', at: at(1), editedAt: at(2) }),
        messageView({ id: 'b', fromMe: false, text: null, isDeleted: true, at: at(3) }),
        messageView({
          id: 'c',
          fromMe: false,
          at: at(4),
          text: 'Yes',
          replyTo: {
            id: 'a',
            fromMe: true,
            text: 'Tonight?',
            isRemoved: false,
            isDeleted: false,
            attachment: null,
          },
          reactions: [{ emoji: '❤️', count: 1, isMine: true }],
        }),
      ],
      [],
      'u-sarah',
    );
    expect(edited).toMatchObject({ id: 'a', isEdited: true });
    expect(deleted).toMatchObject({ id: 'b', text: '', isDeleted: true, from: 'u-sarah' });
    expect(reply).toMatchObject({
      replyTo: { id: 'a', from: ME, text: 'Tonight?' },
      reactions: [{ emoji: '❤️', count: 1, isMine: true }],
    });
  });

  it('says in the list when the last message was deleted for everyone', () => {
    const [theirs, mine] = mapConversations(
      [
        conversationView({
          lastMessage: {
            id: 'x',
            text: null,
            at: at(5),
            fromMe: false,
            status: null,
            isDeleted: true,
            attachment: null,
          },
        }),
        conversationView({
          id: 'c-2',
          lastMessage: {
            id: 'y',
            text: null,
            at: at(5),
            fromMe: true,
            status: 'sent',
            isDeleted: true,
            attachment: null,
          },
        }),
      ],
      [],
      new Set(),
    );
    expect(previewOf(theirs as Conversation)).toEqual({ kind: 'deleted', byMe: false });
    expect(previewOf(mine as Conversation)).toEqual({ kind: 'deleted', byMe: true });
  });
});

describe('Changes waiting for the API', () => {
  beforeEach(() => {
    useMessagesStore.setState({
      mode: 'live',
      heldChanges: {},
      hiddenIds: [],
      conversations: [
        {
          id: 'c-1',
          kind: 'direct',
          personId: 'u-sarah',
          items: mapMessages([messageView({ id: 'm-1', at: at(1) })], [], 'u-sarah'),
          updatedAt: 0,
          timeLabel: '',
          unread: 0,
          isNewPartner: false,
          hasOpened: true,
          isMarkedUnread: false,
          isArchived: false,
          isMuted: false,
          isBlocked: false,
          isLoaded: true,
        },
      ],
    });
  });

  const item = () => useMessagesStore.getState().conversations[0]?.items[0];

  it('stay on screen over an answer that arrives meanwhile, then the API decides', () => {
    const store = useMessagesStore.getState();
    store.editMessage('c-1', 'm-1', 'At eight?');
    const held = store.holdChange('m-1', { text: 'At eight?', isEdited: true });
    // A check that started before the edit answers with the old text.
    store.hydrateThread('c-1', { items: [messageView({ id: 'm-1', at: at(1) })], hasMore: false });
    expect(item()).toMatchObject({ text: 'At eight?', isEdited: true });
    store.releaseChange('m-1', held);
    store.hydrateThread('c-1', {
      items: [messageView({ id: 'm-1', at: at(1), text: 'At eight?', editedAt: at(2) })],
      hasMore: false,
    });
    expect(item()).toMatchObject({ text: 'At eight?', isEdited: true });
  });

  it('lets go only of the change that was answered', () => {
    const store = useMessagesStore.getState();
    const first = store.holdChange('m-1', { reactions: [{ emoji: '👍', count: 1, isMine: true }] });
    store.holdChange('m-1', { reactions: [{ emoji: '❤️', count: 1, isMine: true }] });
    store.releaseChange('m-1', first);
    store.hydrateThread('c-1', { items: [messageView({ id: 'm-1', at: at(1) })], hasMore: false });
    expect(item()).toMatchObject({ reactions: [{ emoji: '❤️', count: 1, isMine: true }] });
  });

  it('deleting for everyone hides the words in the replies that quote it', () => {
    const store = useMessagesStore.getState();
    store.send('c-1', 'Quoting', {
      isOffline: false,
      replyTo: { id: 'm-1', from: ME, text: 'Shall we practise tonight?' },
    });
    store.deleteForEveryone('c-1', 'm-1');
    const [deleted, reply] = useMessagesStore.getState().conversations[0]?.items ?? [];
    expect(deleted).toMatchObject({ isDeleted: true, text: '' });
    expect(reply).toMatchObject({ replyTo: { id: 'm-1', text: null, isDeleted: true } });
  });
});

describe('Checking a thread again', () => {
  const page = (ids: string[], hasMore: boolean) => ({
    items: ids.map((id, index) => messageView({ id, at: at(Number(id.slice(2)) + index * 0) })),
    hasMore,
  });

  it('reloads older pages back to the oldest message shown, newest page first', async () => {
    const messages = vi.fn<MessagesApi['messages']>((_id, options) =>
      Promise.resolve(
        !options?.before
          ? page(['m-40', 'm-50'], true)
          : options.before === 'm-40'
            ? page(['m-20', 'm-30'], true)
            : page(['m-10'], false),
      ),
    );
    const api = { messages } as unknown as MessagesApi;
    const result = await loadThread(api, 'c-1', Date.parse(at(20)));
    expect(result.items.map((view) => view.id)).toEqual(['m-20', 'm-30', 'm-40', 'm-50']);
    expect(result.hasMore).toBe(true);
    expect(messages.mock.calls).toEqual([
      ['c-1', { limit: 50 }],
      ['c-1', { before: 'm-40', limit: 100 }],
    ]);
  });

  it('asks once when nothing older is shown, and stops after its most requests', async () => {
    const messages = vi.fn<MessagesApi['messages']>((_id, options) =>
      Promise.resolve(options?.before ? page(['m-30'], true) : page(['m-40'], true)),
    );
    const api = { messages } as unknown as MessagesApi;
    await loadThread(api, 'c-1', null);
    expect(messages).toHaveBeenCalledTimes(1);
    messages.mockClear();
    await loadThread(api, 'c-1', 0);
    expect(messages).toHaveBeenCalledTimes(REFRESH_MAX_REQUESTS);
  });

  it('starts from the oldest message the API sent, not ones still being sent', () => {
    const items = mapMessages(
      [messageView({ id: 'a', at: at(5) }), messageView({ id: 'b', at: at(9) })],
      [],
      'u-sarah',
    );
    expect(oldestLoadedAt(items)).toBe(Date.parse(at(5)));
    expect(
      oldestLoadedAt([
        { kind: 'text', id: 'p', from: ME, text: 'x', time: '', at: 1, isPending: true },
      ]),
    ).toBeNull();
  });
});
