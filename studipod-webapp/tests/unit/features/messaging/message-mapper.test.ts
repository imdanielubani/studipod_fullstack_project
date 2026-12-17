import { describe, expect, it } from 'vitest';

import {
  buildThread,
  clockOf,
  invitesWith,
  listTimeOf,
  mapConversations,
  mapMessages,
  oldestMessageId,
  prependMessages,
} from '@/features/messaging/lib/message-mapper';
import {
  ME,
  personOf,
  previewOf,
  type Conversation,
  type ThreadItem,
} from '@/features/messaging/lib/sample-messages';

import { apiSession, SARAH } from '../sessions/session-fixtures';
import { conversationView, messageView, NOW } from './message-fixtures';

const WORDS = { today: 'Today', yesterday: 'Yesterday' };
const now = NOW.getTime();

describe('mapConversations', () => {
  it('turns the API list into conversations with the partner registered', () => {
    const [conversation] = mapConversations([conversationView()], [], new Set(), now, WORDS);
    expect(conversation).toMatchObject({
      id: 'c-1',
      kind: 'direct',
      personId: 'u-sarah',
      unread: 1,
      isBlocked: false,
      isLoaded: false,
      cantMessage: null,
      summary: { text: 'See you at seven', fromMe: false },
    });
    expect(personOf('u-sarah')).toMatchObject({
      name: 'Sarah Kingsley',
      firstName: 'Sarah',
      profession: 'Anaesthetics trainee',
      city: 'Leeds',
      hasPresence: false,
    });
  });

  it('marks people you blocked and keeps messages already loaded', () => {
    const loaded: Conversation = {
      ...(mapConversations([conversationView()], [], new Set(), now, WORDS)[0] as Conversation),
      isLoaded: true,
      items: [{ kind: 'text', id: 'm-1', from: ME, text: 'Hi', time: '10:00' }],
    };
    const [again] = mapConversations(
      [conversationView()],
      [loaded],
      new Set(['u-sarah']),
      now,
      WORDS,
    );
    expect(again?.isBlocked).toBe(true);
    expect(again?.isLoaded).toBe(true);
    expect(again?.items).toHaveLength(1);
  });

  it('previews the last message, a removed one and a new partner', () => {
    const [text, removed, fresh] = mapConversations(
      [
        conversationView(),
        conversationView({
          id: 'c-2',
          lastMessage: {
            id: 'x',
            text: null,
            at: NOW.toISOString(),
            fromMe: false,
            status: null,
            isDeleted: false,
            attachment: null,
          },
        }),
        conversationView({ id: 'c-3', lastMessage: null, isNewPartner: true, unreadCount: 0 }),
      ],
      [],
      new Set(),
      now,
      WORDS,
    );
    expect(previewOf(text as Conversation)).toEqual({
      kind: 'text',
      by: 'other',
      text: 'See you at seven',
    });
    expect(previewOf(removed as Conversation)).toEqual({ kind: 'removed' });
    expect(previewOf(fresh as Conversation)).toEqual({ kind: 'new' });
  });
});

describe('listTimeOf', () => {
  it('shows the time today, Yesterday, then dates', () => {
    expect(listTimeOf(now - 60_000, now, WORDS)).toBe(clockOf(now - 60_000));
    expect(listTimeOf(now - 86_400_000, now, WORDS)).toBe('Yesterday');
    expect(listTimeOf(Date.parse('2026-11-04T12:00:00.000Z'), now, WORDS)).toBe('4 Nov');
  });
});

describe('clockOf', () => {
  it('reads the device clock in 12-hour time', () => {
    expect(clockOf(new Date(2026, 10, 26, 16, 33).getTime())).toBe('4:33 PM');
    expect(clockOf(new Date(2026, 10, 26, 0, 5).getTime())).toBe('12:05 AM');
    expect(clockOf(new Date(2026, 10, 26, 12, 0).getTime())).toBe('12:00 PM');
  });
});

describe('mapMessages', () => {
  it('maps messages and keeps ones still sending or failed', () => {
    const pending: ThreadItem = {
      kind: 'text',
      id: 'local-1',
      from: ME,
      text: 'On my way',
      time: '14:59',
      at: now - 1000,
      isPending: true,
    };
    const failed: ThreadItem = {
      ...pending,
      id: 'local-2',
      isPending: false,
      status: 'failed',
      at: now,
    };
    // Within the page's time but no longer in it: deleted, so it goes.
    const gone: ThreadItem = {
      kind: 'text',
      id: 'gone',
      from: ME,
      text: 'x',
      time: '1',
      at: Date.parse('2026-12-12T13:30:00.000Z'),
    };
    const items = mapMessages(
      [
        messageView(),
        messageView({
          id: 'm-2',
          fromMe: false,
          text: null,
          isRemoved: true,
          status: null,
          at: '2026-12-12T14:00:00.000Z',
        }),
      ],
      [pending, failed, gone],
      'u-sarah',
    );
    expect(items.map((item) => item.id)).toEqual(['m-1', 'm-2', 'local-1', 'local-2']);
    expect(items[0]).toMatchObject({ from: ME, status: 'seen' });
    expect(items[1]).toMatchObject({ from: 'u-sarah', isRemoved: true });
  });

  it('keeps older messages loaded before the newest page', () => {
    const older: ThreadItem = {
      kind: 'text',
      id: 'm-0',
      from: 'u-sarah',
      text: 'Morning!',
      time: '09:00',
      at: Date.parse('2026-12-12T09:00:00.000Z'),
    };
    const items = mapMessages([messageView()], [older], 'u-sarah');
    expect(items.map((item) => item.id)).toEqual(['m-0', 'm-1']);
  });
});

describe('older pages', () => {
  it('adds an older page before the thread, once, and finds where the next one starts', () => {
    const shown = mapMessages([messageView()], [], 'u-sarah');
    const page = [
      messageView({ id: 'm-a', fromMe: false, text: 'First', at: '2026-12-10T10:00:00.000Z' }),
      messageView({ id: 'm-b', text: 'Second', at: '2026-12-11T10:00:00.000Z' }),
      messageView(),
    ];
    const items = prependMessages(page, shown, 'u-sarah');
    expect(items.map((item) => item.id)).toEqual(['m-a', 'm-b', 'm-1']);
    expect(oldestMessageId(items)).toBe('m-a');
  });

  it('starts the next page after messages still sending', () => {
    const pending: ThreadItem = {
      kind: 'text',
      id: 'local-1',
      from: ME,
      text: 'Hi',
      time: '08:00',
      at: 1,
      isPending: true,
    };
    expect(oldestMessageId([pending, ...mapMessages([messageView()], [], 'u-sarah')])).toBe('m-1');
    expect(oldestMessageId([])).toBeNull();
  });
});

describe('buildThread', () => {
  it('adds a divider for each day', () => {
    const items: ThreadItem[] = [
      { kind: 'text', id: 'a', from: ME, text: 'x', time: '', at: now - 86_400_000 },
      { kind: 'text', id: 'b', from: ME, text: 'y', time: '', at: now },
    ];
    const thread = buildThread(items, [], WORDS, now);
    expect(thread.map((item) => (item.kind === 'date' ? item.label : item.id))).toEqual([
      'Yesterday',
      'a',
      'Today',
      'b',
    ]);
  });
});

describe('invitesWith', () => {
  it('shows sessions with this partner as invitations, answered by Sessions', () => {
    const sessions = [
      apiSession({ id: 's-in', status: 'proposed', myRole: 'invitee' }),
      apiSession({ id: 's-out', status: 'proposed', myRole: 'organiser' }),
      apiSession({ id: 's-ok', status: 'confirmed' }),
      apiSession({ id: 's-gone', status: 'cancelled' }),
      apiSession({ id: 's-other', participants: [{ ...SARAH, id: 'p-ben' }] }),
    ];
    const invites = invitesWith(sessions, SARAH.id, {
      inCalendar: ['s-ok'],
      partnerName: 'Sarah Kingsley',
    });
    const byId = Object.fromEntries(
      invites.flatMap((item) => (item.kind === 'invite' ? [[item.sessionId, item]] : [])),
    );
    expect(Object.keys(byId)).toEqual(['s-in', 's-out', 's-ok']);
    expect(byId['s-in']).toMatchObject({ from: SARAH.id, invite: { status: 'pending' } });
    expect(byId['s-out']).toMatchObject({ from: ME, invite: { status: 'waiting' } });
    expect(byId['s-ok']).toMatchObject({ invite: { status: 'confirmed', isInCalendar: true } });
    expect(byId['s-in']?.invite.meta).toBe('Final FRCA · with Sarah Kingsley');
  });
});
