import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTypingSignal, TYPING_SIGNAL_MS } from '@/features/messaging/hooks/use-typing-signal';
import { lastSeenOf, toMessagesPerson } from '@/features/messaging/lib/message-mapper';
import { TYPING_SHOWN_MS, useMessagesStore } from '@/features/messaging/lib/messages-store';
import type { Conversation } from '@/features/messaging/lib/sample-messages';

const sendRealtime = vi.hoisted(() => vi.fn());
vi.mock('@/lib/realtime', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sendRealtime,
}));

const NOW = new Date(2026, 11, 12, 15, 0).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('Last seen', () => {
  it('reads like a person would say it', () => {
    expect(lastSeenOf(NOW - 20_000, NOW)).toBe('just now');
    expect(lastSeenOf(NOW - 12 * MINUTE, NOW)).toBe('12 min ago');
    expect(lastSeenOf(new Date(2026, 11, 12, 9, 5).getTime(), NOW)).toBe('today at 9:05 AM');
    expect(lastSeenOf(new Date(2026, 11, 11, 22, 30).getTime(), NOW)).toBe('yesterday at 10:30 PM');
    expect(lastSeenOf(new Date(2026, 11, 9, 8, 0).getTime(), NOW)).toBe('on Wed');
    expect(lastSeenOf(new Date(2026, 10, 4, 8, 0).getTime(), NOW)).toBe('on 4 Nov');
  });

  it('shows online status only when the API shares it', () => {
    const partner = {
      id: 'u-1',
      fullName: 'Sarah Kingsley',
      firstName: 'Sarah',
      initials: 'SK',
      avatarUrl: null,
      profession: null,
      city: null,
    };
    expect(toMessagesPerson({ ...partner, presence: null }, NOW).hasPresence).toBe(false);
    const online = toMessagesPerson(
      { ...partner, presence: { isOnline: true, lastSeenAt: null } },
      NOW,
    );
    expect(online).toMatchObject({ hasPresence: true, isOnline: true });
    const away = toMessagesPerson(
      {
        ...partner,
        presence: { isOnline: false, lastSeenAt: new Date(NOW - 2 * HOUR).toISOString() },
      },
      NOW,
    );
    expect(away).toMatchObject({
      hasPresence: true,
      isOnline: false,
      lastSeen: 'today at 1:00 PM',
      lastSeenMs: NOW - 2 * HOUR,
    });
    // Shared but never seen and not online: still "Offline", never hidden.
    const never = toMessagesPerson(
      { ...partner, presence: { isOnline: false, lastSeenAt: null } },
      NOW,
    );
    expect(never).toMatchObject({ hasPresence: true, isOnline: false, lastSeenMs: null });
  });
});

describe('Typing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    sendRealtime.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tells the other person at most every 2 seconds, and only with text', () => {
    const { result } = renderHook(() => useTypingSignal('c-1', true));
    result.current('   ');
    expect(sendRealtime).not.toHaveBeenCalled();
    result.current('H');
    result.current('He');
    expect(sendRealtime).toHaveBeenCalledTimes(1);
    expect(sendRealtime).toHaveBeenCalledWith('/chat', 'typing', { conversationId: 'c-1' });
    vi.advanceTimersByTime(TYPING_SIGNAL_MS);
    result.current('Hel');
    expect(sendRealtime).toHaveBeenCalledTimes(2);
  });

  it('says nothing where you can’t write', () => {
    const { result } = renderHook(() => useTypingSignal('c-1', false));
    result.current('Hello');
    expect(sendRealtime).not.toHaveBeenCalled();
  });

  it('shows "… is typing" for a few quiet seconds, and not to someone you blocked', () => {
    const conversation = {
      id: 'c-1',
      kind: 'direct',
      personId: 'u-1',
      items: [],
      updatedAt: 0,
      timeLabel: '',
      unread: 0,
      isMarkedUnread: false,
      isArchived: false,
      isMuted: false,
      isBlocked: false,
    } as unknown as Conversation;
    useMessagesStore.setState({
      conversations: [conversation, { ...conversation, id: 'c-2', isBlocked: true }],
    });
    const typingOf = (id: string) =>
      useMessagesStore.getState().conversations.find((entry) => entry.id === id)?.typing;
    act(() => useMessagesStore.getState().showTyping('c-1'));
    act(() => useMessagesStore.getState().showTyping('c-2'));
    expect(typingOf('c-1')).toBe('u-1');
    expect(typingOf('c-2')).toBeUndefined();
    act(() => vi.advanceTimersByTime(TYPING_SHOWN_MS - 1));
    expect(typingOf('c-1')).toBe('u-1');
    act(() => vi.advanceTimersByTime(1));
    expect(typingOf('c-1')).toBeUndefined();
  });
});
