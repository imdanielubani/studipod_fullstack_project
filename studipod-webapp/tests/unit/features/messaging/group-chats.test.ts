import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createMockGroupsApi } from '../../../support/mocks/groups/mock-groups-api';
import { MOCK_ME_ID, resetMockGroupsState } from '../../../support/mocks/groups/mock-groups-state';
import type { ConversationView, MessageSender } from '@/features/messaging/api';
import { conversationSchema, messageSchema } from '@/features/messaging/api/http-messages-api';
import { createMockMessagesApi } from '../../../support/mocks/messaging/mock-messages-api';
import { mapConversations, mapMessages } from '@/features/messaging/lib/message-mapper';
import {
  memberCountOf,
  personOf,
  previewOf,
  searchMessages,
} from '@/features/messaging/lib/message-model';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { ApiError } from '@/lib/api/api-error';

import { conversationView, messageView, NOW } from './message-fixtures';

const WORDS = { today: 'Today', yesterday: 'Yesterday' };
const now = NOW.getTime();

const CHIDI: MessageSender = {
  id: 'u-chidi',
  fullName: 'Chidi Okafor',
  firstName: 'Chidi',
  initials: 'CO',
  avatarUrl: null,
  role: 'moderator',
};

function groupView(parts: Partial<ConversationView> = {}): ConversationView {
  return conversationView({
    id: 'c-group',
    kind: 'group',
    partner: null,
    group: {
      id: 'g-1',
      name: 'Final FRCA, Sep 2027',
      initials: 'FF',
      memberCount: 6,
      myRole: 'member',
      status: 'active',
    },
    lastMessage: {
      id: 'm-9',
      text: 'Mock viva on Sunday?',
      at: '2026-12-12T14:00:00.000Z',
      fromMe: false,
      status: null,
      isDeleted: false,
      attachment: null,
      sender: CHIDI,
    },
    ...parts,
  });
}

describe('group chats from the API', () => {
  it('reads a one-to-one conversation from an API before groups', () => {
    const { kind, group, ...older } = conversationView();
    void kind;
    void group;
    const parsed = conversationSchema.parse(older);
    expect(parsed.kind).toBe('direct');
    expect(parsed.group).toBeNull();
    expect(parsed.lastMessage?.sender).toBeNull();
  });

  it('refuses a group chat without its group', () => {
    expect(() => conversationSchema.parse({ ...groupView(), group: null })).toThrow();
    expect(conversationSchema.parse(groupView()).group?.name).toBe('Final FRCA, Sep 2027');
  });

  it('maps a group chat with its group, member count and suspended state', () => {
    const [conversation] = mapConversations(
      [groupView({ cantMessageReason: 'groupSuspended', canMessage: false })],
      [],
      new Set(),
      now,
      WORDS,
    );
    expect(conversation).toMatchObject({
      kind: 'group',
      cantMessage: 'groupSuspended',
      group: { name: 'Final FRCA, Sep 2027', groupId: 'g-1', myRole: 'member' },
    });
    expect(conversation?.personId).toBeUndefined();
    expect(memberCountOf(conversation!.group!)).toBe(6);
    expect(conversation?.isBlocked).toBe(false);
  });

  it('previews the last message with the sender’s first name', () => {
    const [conversation] = mapConversations([groupView()], [], new Set(), now, WORDS);
    expect(previewOf(conversation!)).toMatchObject({
      kind: 'text',
      by: 'member',
      firstName: 'Chidi',
      text: 'Mock viva on Sunday?',
    });
  });

  it('puts each message under its sender, with their role', () => {
    const items = mapMessages(
      [
        messageView({ id: 'm-1', fromMe: false, status: null, sender: CHIDI }),
        messageView({
          id: 'm-2',
          fromMe: false,
          status: null,
          sender: {
            ...CHIDI,
            id: 'u-mei',
            fullName: 'Mei Chen',
            firstName: 'Mei',
            initials: 'MC',
            role: 'member',
          },
        }),
        messageView({ id: 'm-3', fromMe: true, status: 'sent', sender: null }),
      ],
      [],
      '',
    );
    expect(items[0]).toMatchObject({ from: 'u-chidi', role: 'moderator' });
    expect(items[1]).toMatchObject({ from: 'u-mei', role: 'member' });
    expect(items[2]).toMatchObject({ status: 'sent' });
    expect(personOf('u-mei').name).toBe('Mei Chen');
  });

  it('reads a message’s sender, and none from an older API', () => {
    const { sender, ...older } = messageView({ sender: CHIDI });
    expect(messageSchema.parse({ ...older, sender }).sender?.role).toBe('moderator');
    expect(messageSchema.parse(older).sender).toBeNull();
  });
});

describe('the mock Messages API’s group chats', () => {
  beforeEach(() => {
    registerSampleMessagePeople();
    resetMockGroupsState();
  });
  afterEach(() => {
    resetMockGroupsState();
  });

  it('lists the chats of the groups the candidate is in, also under Groups', async () => {
    const api = createMockMessagesApi();
    const all = await api.conversations('all');
    const groups = await api.conversations('groups');
    expect(groups.items.length).toBeGreaterThan(0);
    expect(groups.items.every((view) => view.kind === 'group' && view.partner === null)).toBe(true);
    expect(all.items.some((view) => view.id === 'c-group-final-frca')).toBe(true);
    // Not a member of the open physics club: no chat.
    expect(all.items.some((view) => view.group?.id === 'g-physics-club')).toBe(false);
  });

  it('names senders and keeps group messages at Sent', async () => {
    const api = createMockMessagesApi();
    const page = await api.messages('c-group-final-frca');
    const theirs = page.items.find((message) => !message.fromMe);
    expect(theirs?.sender?.fullName).toBeTruthy();
    const sent = await api.send('c-group-final-frca', 'See you Sunday');
    expect(sent.status).toBe('sent');
    expect(sent.sender?.id).toBe(MOCK_ME_ID);
  });

  it('keeps a suspended group read-only', async () => {
    const api = createMockMessagesApi();
    const view = await api.conversation('c-group-night-shift');
    expect(view.cantMessageReason).toBe('groupSuspended');
    await expect(api.send('c-group-night-shift', 'Hello')).rejects.toBeInstanceOf(ApiError);
  });

  it('adds a chat on joining and drops it on leaving', async () => {
    const groups = createMockGroupsApi({ latencyMs: 0 });
    const api = createMockMessagesApi();
    const joined = await groups.join('g-physics-club');
    expect(
      (await api.conversations('groups')).items.some((v) => v.id === joined.conversationId),
    ).toBe(true);
    await groups.leave('g-physics-club');
    expect(
      (await api.conversations('groups')).items.some((v) => v.id === joined.conversationId),
    ).toBe(false);
  });

  it('needs the reported messages in a group chat', async () => {
    const api = createMockMessagesApi();
    await expect(
      api.report({ conversationId: 'c-group-final-frca', reason: 'spam', details: '' } as never),
    ).rejects.toBeInstanceOf(ApiError);
  });
});

describe('messages from people you blocked', () => {
  const OLIVIA: MessageSender = {
    id: 'u-olivia',
    fullName: 'Olivia Grant',
    firstName: 'Olivia',
    initials: 'OG',
    avatarUrl: null,
    role: 'member',
  };

  it('reads senderBlockedByYou, and false from an older API', () => {
    const { senderBlockedByYou, ...older } = messageView({ senderBlockedByYou: true });
    expect(messageSchema.parse({ ...older, senderBlockedByYou }).senderBlockedByYou).toBe(true);
    expect(messageSchema.parse(older).senderBlockedByYou).toBe(false);
    const view = groupView();
    expect(conversationSchema.parse(view).lastMessage?.senderBlockedByYou).toBe(false);
  });

  it('marks the message to show collapsed, but never your own', () => {
    const items = mapMessages(
      [
        messageView({
          id: 'm-1',
          fromMe: false,
          status: null,
          sender: OLIVIA,
          senderBlockedByYou: true,
        }),
        messageView({ id: 'm-2', fromMe: false, status: null, sender: CHIDI }),
        messageView({ id: 'm-3', fromMe: true, status: 'sent', senderBlockedByYou: true }),
      ],
      [],
      '',
    );
    expect(items[0]).toMatchObject({ from: 'u-olivia', isFromBlocked: true });
    expect(items[1]).not.toHaveProperty('isFromBlocked');
    expect(items[2]).not.toHaveProperty('isFromBlocked');
  });

  it('previews a last message from someone you blocked without its words', () => {
    const [conversation] = mapConversations(
      [
        groupView({
          lastMessage: {
            id: 'm-9',
            text: 'Paid answers here',
            at: '2026-12-12T14:00:00.000Z',
            fromMe: false,
            status: null,
            isDeleted: false,
            attachment: null,
            sender: OLIVIA,
            senderBlockedByYou: true,
          },
        }),
      ],
      [],
      new Set(),
      now,
      WORDS,
    );
    expect(previewOf(conversation!)).toEqual({ kind: 'fromBlocked' });
  });

  it('has one in the sample group, kept out of search', () => {
    const group = SAMPLE_CONVERSATIONS.find((entry) => entry.kind === 'group');
    const blocked = group?.items.find((item) => item.kind === 'text' && item.isFromBlocked);
    expect(blocked).toMatchObject({ from: 'olivia' });
    expect(personOf('olivia').name).toBe('Olivia Grant');
    expect(searchMessages(SAMPLE_CONVERSATIONS, 'paid answers').messages).toHaveLength(0);
  });

  it('comes from the mock for Olivia Grant’s group messages', async () => {
    resetMockGroupsState();
    const api = createMockMessagesApi();
    const page = await api.messages('c-group-final-frca');
    const fromOlivia = page.items.find((message) => message.sender?.id === 'olivia');
    expect(fromOlivia?.senderBlockedByYou).toBe(true);
    expect(page.items.filter((message) => message.senderBlockedByYou)).toHaveLength(1);
    const night = await api.conversation('c-group-night-shift');
    expect(night.lastMessage?.senderBlockedByYou).toBe(true);
    resetMockGroupsState();
  });
});
