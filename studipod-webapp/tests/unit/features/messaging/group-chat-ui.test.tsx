import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GroupsApi } from '@/features/groups/api';
import { createMockGroupsApi } from '@/features/groups/api/mock-groups-api';
import { resetMockGroupsState } from '@/features/groups/api/mock-groups-state';
import type { ConversationView, MessagesApi } from '@/features/messaging/api';
import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { SAMPLE_CONVERSATIONS } from '@/features/messaging/lib/sample-messages';
import { messages } from '@/i18n/messages';

import { conversationView, messageView } from './message-fixtures';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    dismiss: vi.fn(),
  },
}));

let route: { conversationId?: string } = {};
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => (route.conversationId ? `/messages/${route.conversationId}` : '/messages'),
  useParams: () => (route.conversationId ? { conversationId: route.conversationId } : {}),
  useSearchParams: () => new URLSearchParams(),
}));

const api = {
  conversations: vi.fn<MessagesApi['conversations']>(),
  unread: vi.fn<MessagesApi['unread']>(),
  start: vi.fn<MessagesApi['start']>(),
  conversation: vi.fn<MessagesApi['conversation']>(),
  messages: vi.fn<MessagesApi['messages']>(),
  send: vi.fn<MessagesApi['send']>(),
  sendFile: vi.fn<MessagesApi['sendFile']>(),
  accept: vi.fn<MessagesApi['accept']>(),
  decline: vi.fn<MessagesApi['decline']>(),
  read: vi.fn<MessagesApi['read']>(),
  update: vi.fn<MessagesApi['update']>(),
  deleteForMe: vi.fn<MessagesApi['deleteForMe']>(),
  restore: vi.fn<MessagesApi['restore']>(),
  edit: vi.fn<MessagesApi['edit']>(),
  deleteForEveryone: vi.fn<MessagesApi['deleteForEveryone']>(),
  react: vi.fn<MessagesApi['react']>(),
  unreact: vi.fn<MessagesApi['unreact']>(),
  search: vi.fn<MessagesApi['search']>(),
  presenceSettings: vi.fn<MessagesApi['presenceSettings']>(),
  setPresenceSettings: vi.fn<MessagesApi['setPresenceSettings']>(),
  report: vi.fn<MessagesApi['report']>(),
} satisfies MessagesApi;

// Messages talks to the API (not the built-in sample) in these tests.
vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  messagesSource: () => 'http',
  loadMessagesApi: () => Promise.resolve(api),
}));

const partners = { listBlocks: vi.fn(), block: vi.fn(), unblock: vi.fn() };
vi.mock('@/features/matching/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadPartnersApi: () => Promise.resolve(partners),
}));

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

function renderMessages(next: typeof route = {}) {
  route = next;
  return render(
    <Providers>
      <MessagesFrame />
    </Providers>,
  );
}

let groupsApi: GroupsApi;
vi.mock('@/features/groups/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadGroupsApi: () => Promise.resolve(groupsApi),
}));

const CHIDI = {
  id: 'chidi',
  fullName: 'Chidi Okafor',
  firstName: 'Chidi',
  initials: 'CO',
  avatarUrl: null,
  role: 'moderator' as const,
};

function groupChat(parts: Partial<ConversationView> = {}): ConversationView {
  return conversationView({
    id: 'c-group-final-frca',
    kind: 'group',
    partner: null,
    group: {
      id: 'g-final-frca-sep-2027',
      name: 'Final FRCA, Sep 2027',
      initials: 'FF',
      memberCount: 6,
      myRole: 'member',
      status: 'active',
    },
    lastMessage: {
      id: 'gm-2',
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

const region = () => screen.findByRole('region', { name: /Final FRCA, Sep 2027/ });

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  partners.listBlocks.mockReset().mockResolvedValue([]);
  resetMockGroupsState();
  groupsApi = createMockGroupsApi({ latencyMs: 0 });
  api.conversations.mockImplementation((filter) =>
    Promise.resolve({
      items: filter === 'archived' ? [] : [groupChat(), conversationView()],
      unreadTotal: 1,
      restriction: null,
      requestsCount: 0,
    }),
  );
  api.messages.mockResolvedValue({
    items: [
      messageView({
        id: 'gm-1',
        fromMe: false,
        status: null,
        text: 'Mock viva on Sunday?',
        sender: CHIDI,
      }),
      messageView({ id: 'gm-2', fromMe: true, status: 'sent', text: 'Count me in.', sender: null }),
    ],
    hasMore: false,
  });
  api.read.mockResolvedValue(undefined);
  api.unread.mockResolvedValue(1);
  useMessagesStore.setState({
    mode: 'sample',
    seed: null,
    conversations: SAMPLE_CONVERSATIONS,
    restriction: null,
    unreadTotal: null,
    hiddenIds: [],
    liveStatus: 'loading',
  });
});

describe('a live study group chat', () => {
  it('lists it under Groups with the sender’s first name', async () => {
    renderMessages();
    const list = await screen.findByRole('list', { name: 'Conversations' });
    expect(within(list).getByText(/Chidi: Mock viva on Sunday\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Groups/ }));
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Conversations' })).queryByText('Sarah Kingsley'),
      ).toBeNull(),
    );
  });

  it('names the sender and their role, and lets members write', async () => {
    renderMessages({ conversationId: 'c-group-final-frca' });
    const thread = await region();
    expect(await within(thread).findByText('Chidi Okafor · Moderator')).toBeTruthy();
    expect(within(thread).getByRole('textbox')).toBeTruthy();
    expect(within(thread).queryByRole('link', { name: 'Invite to a session' })).toBeNull();
    expect(within(thread).queryByText(/Seen|Delivered/)).toBeNull();
  });

  it('shows a suspended group as read-only', async () => {
    api.conversations.mockImplementation((filter) =>
      Promise.resolve({
        items:
          filter === 'archived'
            ? []
            : [
                groupChat({
                  canMessage: false,
                  cantMessageReason: 'groupSuspended',
                  group: {
                    id: 'g-night-shift',
                    name: 'Final FRCA, Sep 2027',
                    initials: 'FF',
                    memberCount: 6,
                    myRole: 'member',
                    status: 'suspended',
                  },
                }),
              ],
        unreadTotal: 0,
        restriction: null,
        requestsCount: 0,
      }),
    );
    renderMessages({ conversationId: 'c-group-final-frca' });
    const thread = await region();
    expect(
      await within(thread).findByText('This group is suspended. Members can read but not write.'),
    ).toBeTruthy();
    expect(within(thread).queryByRole('textbox')).toBeNull();
  });

  it('shows the group’s members and roles in Group info, with its page', async () => {
    renderMessages({ conversationId: 'c-group-final-frca' });
    const thread = await region();
    await within(thread).findByText('Chidi Okafor · Moderator');
    fireEvent.click(within(thread).getByRole('button', { name: 'Group info' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Sarah Kelly')).toBeTruthy();
    expect(within(dialog).getByText('Owner')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'View group page' }).getAttribute('href')).toBe(
      '/groups/g-final-frca-sep-2027',
    );
    expect(within(dialog).queryByRole('button', { name: 'Report group' })).toBeNull();
  });
});
