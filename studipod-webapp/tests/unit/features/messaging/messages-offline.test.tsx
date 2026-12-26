import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import {
  lastSeenWordsOf,
  presenceTextOf,
  registerMessagePeople,
  type Conversation,
  type Person,
} from '@/features/messaging/lib/message-model';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { messages } from '@/i18n/messages';
import type { PresenceWords } from '@/lib/presence/presence-status';

let route: { conversationId?: string } = {};
// The chats here are seeded into the Messages store; loading them from the API is
// messages-live.test.tsx's job.
vi.mock('@/features/messaging/components/messages-sync', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  MessagesSync: () => null,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => (route.conversationId ? `/messages/${route.conversationId}` : '/messages'),
  useParams: () => (route.conversationId ? { conversationId: route.conversationId } : {}),
  useSearchParams: () => new URLSearchParams(),
}));

const NOW = new Date(2026, 11, 16, 15, 0).getTime();
const MINUTE = 60_000;

const WORDS: PresenceWords = {
  online: 'Online',
  offline: 'Offline',
  lastSeen: (when) => `Last seen ${when}`,
  onlineLabel: (name) => `${name} is online`,
  offlineLabel: (name) => `${name} is offline`,
  lastSeenLabel: (name, when) => `${name} is offline, last seen ${when}`,
};

/** Someone from the API: shared status, offline, never seen unless given. */
function apiPerson(id: string, changes: Partial<Person> = {}): Person {
  return {
    id,
    name: 'Amaka Eze',
    firstName: 'Amaka',
    initials: 'AE',
    tone: 'blue',
    profession: 'Medical doctor',
    city: 'Leeds',
    isOnline: false,
    lastSeen: '',
    lastSeenMs: null,
    hasPresence: true,
    profileId: id,
    ...changes,
  };
}

const sample = (id: string) =>
  SAMPLE_CONVERSATIONS.find((entry) => entry.id === id) as Conversation;
const direct = (personId: string, changes: Partial<Conversation> = {}): Conversation => ({
  ...sample('ben'),
  id: `c-${personId}`,
  personId,
  isBlocked: false,
  ...changes,
});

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

beforeEach(() => {
  registerSampleMessagePeople();
  useMessagesStore.setState({
    seed: 'live',
    liveStatus: 'ready',
    conversations: SAMPLE_CONVERSATIONS,
  });
});

describe('Messages status words', () => {
  it('says Online, Last seen from the time, or Offline when shared but never seen', () => {
    registerMessagePeople([
      apiPerson('u-on', { isOnline: true }),
      apiPerson('u-seen', { lastSeenMs: NOW - 12 * MINUTE, lastSeen: 'stale words' }),
      apiPerson('u-never'),
    ]);
    expect(presenceTextOf(direct('u-on'), WORDS, NOW)).toBe('Online');
    // Worked out from the time, so it moves on as minutes pass.
    expect(presenceTextOf(direct('u-seen'), WORDS, NOW)).toBe('Last seen 12 min ago');
    expect(presenceTextOf(direct('u-seen'), WORDS, NOW + MINUTE)).toBe('Last seen 13 min ago');
    expect(presenceTextOf(direct('u-never'), WORDS, NOW)).toBe('Offline');
  });

  it('says nothing when the status is hidden, someone is blocked, or for a group', () => {
    registerMessagePeople([
      apiPerson('u-hidden', { hasPresence: false, lastSeenMs: NOW - MINUTE }),
      apiPerson('u-blocked', { isOnline: true }),
    ]);
    expect(presenceTextOf(direct('u-hidden'), WORDS, NOW)).toBeNull();
    expect(presenceTextOf(direct('u-blocked', { isBlocked: true }), WORDS, NOW)).toBeNull();
    expect(presenceTextOf(sample('final-frca-sep-2027'), WORDS, NOW)).toBeNull();
  });

  it('keeps the sample’s own words when there is no time', () => {
    expect(lastSeenWordsOf({ lastSeen: 'yesterday', lastSeenMs: null }, NOW)).toBe('yesterday');
    expect(lastSeenWordsOf({ lastSeen: '' }, NOW)).toBeNull();
  });
});

describe('Messages rows and header', { timeout: 20_000 }, () => {
  it('says Offline or Last seen in a row’s label and under the name, nothing for groups', () => {
    globalThis.__mediaMatches = true;
    renderMessages();
    const ben = document.querySelector('[data-conversation-id="ben"]') as HTMLElement;
    expect(ben.getAttribute('aria-label')).toContain('Last seen yesterday');
    expect(ben.querySelector('[data-presence-text="offline"]')?.textContent).toBe(
      'Last seen yesterday',
    );
    const sarah = document.querySelector('[data-conversation-id="sarah"]') as HTMLElement;
    expect(sarah.getAttribute('aria-label')).toContain('Online');
    const group = document.querySelector(
      '[data-conversation-id="final-frca-sep-2027"]',
    ) as HTMLElement;
    expect(group.querySelector('[data-presence-text]')).toBeNull();
    expect(group.getAttribute('aria-label')).not.toMatch(/Online|Offline|Last seen/);
  });

  it('gives the offline dot a hollow ring, not a colour alone', () => {
    globalThis.__mediaMatches = true;
    renderMessages();
    const dot = document.querySelector(
      '[data-conversation-id="ben"] [data-presence="offline"]',
    ) as HTMLElement;
    expect(dot.className).toContain('border-line-strong');
  });

  it('says Offline in the thread header when the time isn’t known', () => {
    registerMessagePeople([apiPerson('u-never')]);
    useMessagesStore.setState({
      seed: 'live',
      conversations: [...SAMPLE_CONVERSATIONS, direct('u-never', { statusNote: undefined })],
    });
    globalThis.__mediaMatches = true;
    renderMessages({ conversationId: 'c-u-never' });
    const header = screen.getByRole('region', { name: 'Conversation with Amaka Eze' });
    expect(header.textContent).toContain('Offline · Medical doctor · Leeds');
  });
});
