import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GroupsApi } from '@/features/groups/api';
import { createMockGroupsApi } from '../../../support/mocks/groups/mock-groups-api';
import { resetMockGroupsState } from '../../../support/mocks/groups/mock-groups-state';
import type { ConversationView, MessagesApi } from '@/features/messaging/api';
import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { messages } from '@/i18n/messages';

import { conversationView, messageView } from './message-fixtures';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: (content: unknown) => notifyInfo(content),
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
  replyToStory: vi.fn<MessagesApi['replyToStory']>(),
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
  registerSampleMessagePeople();
  notifySuccess.mockClear();
  notifyError.mockClear();
  notifyInfo.mockClear();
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
    // The message box (a combobox once the group's members load, for @mentions).
    expect(thread.querySelector('textarea')).toBeTruthy();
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
    expect(thread.querySelector('textarea')).toBeNull();
  });

  it('shows the group’s members and roles in Group info, with its page', async () => {
    renderMessages({ conversationId: 'c-group-final-frca' });
    const thread = await region();
    await within(thread).findByText('Chidi Okafor · Moderator');
    const groupName = (thread.getAttribute('aria-label') ?? '').replace('Conversation with ', '');
    fireEvent.click(within(thread).getByRole('button', { name: groupName }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Sarah Kelly')).toBeTruthy();
    expect(within(dialog).getByText('Admin')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'View group page' }).getAttribute('href')).toBe(
      '/groups/g-final-frca-sep-2027',
    );
    expect(within(dialog).getByRole('button', { name: 'Report group' })).toBeTruthy();
  });
});

const lastSuccess = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description: string };

async function openGroupInfo() {
  const thread = await region();
  await within(thread).findByText('Chidi Okafor · Moderator');
  const groupName = (thread.getAttribute('aria-label') ?? '').replace('Conversation with ', '');
  fireEvent.click(within(thread).getByRole('button', { name: groupName }));
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByText('Sarah Kelly');
  return dialog;
}

// Each test opens two or three popups over all of Messages: slow on a busy machine.
describe('leaving and reporting a group from Group info', { timeout: 20_000 }, () => {
  it('asks before leaving, and Cancel keeps the chat', async () => {
    const leave = vi.fn(() => Promise.resolve());
    groupsApi = { ...createMockGroupsApi({ latencyMs: 0 }), leave };
    renderMessages({ conversationId: 'c-group-final-frca' });
    fireEvent.click(within(await openGroupInfo()).getByRole('button', { name: 'Leave group' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Leave Final FRCA, Sep 2027?' });
    expect(leave).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(leave).not.toHaveBeenCalled();

    fireEvent.click(within(await openGroupInfo()).getByRole('button', { name: 'Leave group' }));
    const again = await screen.findByRole('alertdialog', { name: 'Leave Final FRCA, Sep 2027?' });
    fireEvent.click(within(again).getByRole('button', { name: 'Leave group' }));
    await waitFor(() => expect(leave).toHaveBeenCalledWith('g-final-frca-sep-2027'));
    await waitFor(() => expect(lastSuccess()?.title).toBe('You left Final FRCA, Sep 2027'));
  });

  it('reports the group, and can leave it in the same step', async () => {
    const report = vi.fn(() => Promise.resolve());
    groupsApi = { ...createMockGroupsApi({ latencyMs: 0 }), report };
    renderMessages({ conversationId: 'c-group-final-frca' });
    fireEvent.click(within(await openGroupInfo()).getByRole('button', { name: 'Report group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Report this group' });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Inappropriate or offensive' }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Also leave this group' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith('g-final-frca-sep-2027', {
        reason: 'offensive',
        alsoLeave: true,
      }),
    );
    await waitFor(() => expect(lastSuccess()?.title).toBe('Report sent'));
    expect(lastSuccess().description).toBe(
      'Thanks. Our team will review Final FRCA, Sep 2027. You left the group and its chat.',
    );
  });

  it('says kindly that the group was already reported', async () => {
    await groupsApi.report('g-final-frca-sep-2027', { reason: 'spam' });
    renderMessages({ conversationId: 'c-group-final-frca' });
    fireEvent.click(within(await openGroupInfo()).getByRole('button', { name: 'Report group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Report this group' });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Harassment or bullying' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(notifyInfo).toHaveBeenCalled());
    expect(notifyInfo.mock.calls[0]?.[0]).toMatchObject({ title: 'Already reported' });
    expect(notifyError).not.toHaveBeenCalled();
  });
});

const OLIVIA = {
  id: 'u-olivia',
  fullName: 'Olivia Grant',
  firstName: 'Olivia',
  initials: 'OG',
  avatarUrl: null,
  role: 'member' as const,
};

describe('messages from someone you blocked', () => {
  it('shows them collapsed, with no options, until Show message', async () => {
    api.messages.mockResolvedValue({
      items: [
        messageView({
          id: 'gm-1',
          fromMe: false,
          status: null,
          text: 'Mock viva on Sunday?',
          sender: CHIDI,
        }),
        messageView({
          id: 'gm-olivia',
          fromMe: false,
          status: null,
          text: 'Paid answers here',
          sender: OLIVIA,
          senderBlockedByYou: true,
        }),
      ],
      hasMore: false,
    });
    renderMessages({ conversationId: 'c-group-final-frca' });
    const thread = await region();
    expect(await within(thread).findByText('You blocked Olivia Grant.')).toBeTruthy();
    expect(within(thread).queryByText('Paid answers here')).toBeNull();
    const row = thread.querySelector('[data-message-id="gm-olivia"]') as HTMLElement;
    expect(within(row).queryByRole('button', { name: 'Actions for this message' })).toBeNull();
    fireEvent.click(within(thread).getByRole('button', { name: 'Show message from Olivia Grant' }));
    expect(await within(thread).findByText('Paid answers here')).toBeTruthy();
    expect(within(thread).queryByText('You blocked Olivia Grant.')).toBeNull();
  });

  it('previews it in the list without its words', async () => {
    api.conversations.mockImplementation((filter) =>
      Promise.resolve({
        items:
          filter === 'archived'
            ? []
            : [
                groupChat({
                  lastMessage: {
                    id: 'gm-olivia',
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
        unreadTotal: 0,
        restriction: null,
        requestsCount: 0,
      }),
    );
    renderMessages();
    const list = await screen.findByRole('list', { name: 'Conversations' });
    expect(await within(list).findByText('Message from someone you blocked')).toBeTruthy();
    expect(within(list).queryByText(/Paid answers/)).toBeNull();
  });
});
