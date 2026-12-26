import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MessagesApi } from '@/features/messaging/api';
import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { messages } from '@/i18n/messages';

import { conversationView, messageView, SARAH_PERSON } from './message-fixtures';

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
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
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

beforeEach(() => {
  registerSampleMessagePeople();
  for (const fn of Object.values(api)) fn.mockReset();
  partners.listBlocks.mockReset().mockResolvedValue([]);
  partners.block.mockReset().mockResolvedValue(undefined);
  partners.unblock.mockReset().mockResolvedValue(undefined);
  notifySuccess.mockClear();
  notifyError.mockClear();
  api.conversations.mockImplementation((filter) =>
    Promise.resolve({
      items: filter === 'archived' ? [] : [conversationView()],
      unreadTotal: 1,
      restriction: null,
      requestsCount: 0,
    }),
  );
  api.messages.mockResolvedValue({
    items: [
      messageView(),
      messageView({ id: 'm-2', fromMe: false, text: 'See you at seven', status: null }),
    ],
    hasMore: false,
  });
  api.read.mockResolvedValue(undefined);
  api.unread.mockResolvedValue(1);
  api.update.mockResolvedValue(conversationView());
  useMessagesStore.setState({
    seed: null,
    conversations: SAMPLE_CONVERSATIONS,
    restriction: null,
    unreadTotal: null,
    hiddenIds: [],
    liveStatus: 'loading',
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const TUNDE = {
  ...SARAH_PERSON,
  id: 'u-tunde',
  fullName: 'Tunde Bakare',
  firstName: 'Tunde',
  initials: 'TB',
};

/** Sarah in All, Tunde's request under Requests (with his one message). */
function withRequest() {
  const request = conversationView({
    id: 'c-tunde',
    partner: TUNDE,
    request: { fromMe: false },
    canMessage: false,
    cantMessageReason: 'requestPending',
    isNewPartner: false,
  });
  api.conversations.mockImplementation((filter) =>
    Promise.resolve({
      items: filter === 'requests' ? [request] : filter === 'archived' ? [] : [conversationView()],
      unreadTotal: 1,
      requestsCount: 1,
      restriction: null,
    }),
  );
  api.messages.mockImplementation((id) =>
    Promise.resolve({
      items:
        id === 'c-tunde'
          ? [messageView({ id: 't-1', fromMe: false, text: 'Revise together?', status: null })]
          : [messageView()],
      hasMore: false,
    }),
  );
  return request;
}

describe('Messages › message requests', () => {
  it('shows Message requests above All and lists the request there only', async () => {
    withRequest();
    renderMessages();
    const entry = await screen.findByRole('button', { name: /Message requests/ });
    expect(entry.textContent).toContain('1 person wants to message you');
    expect(screen.queryByRole('link', { name: /Tunde Bakare/ })).toBeNull();
    fireEvent.click(entry);
    const list = await screen.findByRole('list', { name: 'Message requests' });
    expect(within(list).getByText('Tunde Bakare')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to conversations' }));
    expect(await screen.findByRole('button', { name: /Message requests/ })).toBeTruthy();
  });

  it('accepts a request: the composer replaces Accept, Delete and Block', async () => {
    const request = withRequest();
    const accepted = { ...request, request: null, canMessage: true, cantMessageReason: null };
    api.accept.mockImplementation(() => {
      // From now on the API lists it under All.
      api.conversations.mockImplementation((filter) =>
        Promise.resolve({
          items:
            filter === 'requests' || filter === 'archived' ? [] : [conversationView(), accepted],
          unreadTotal: 1,
          requestsCount: 0,
          restriction: null,
        }),
      );
      return Promise.resolve(accepted);
    });
    renderMessages({ conversationId: 'c-tunde' });
    const bar = await screen.findByRole('region', { name: 'Tunde Bakare wants to message you' });
    expect(screen.queryByLabelText('Message to Tunde Bakare')).toBeNull();
    fireEvent.click(within(bar).getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(api.accept).toHaveBeenCalledWith('c-tunde'));
    expect(await screen.findByLabelText('Message to Tunde Bakare')).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Request accepted' }),
    );
  });

  it('goes back to the conversations once the last request is answered', async () => {
    const request = withRequest();
    const accepted = { ...request, request: null, canMessage: true, cantMessageReason: null };
    api.accept.mockImplementation(() => {
      api.conversations.mockImplementation((filter) =>
        Promise.resolve({
          items:
            filter === 'requests' || filter === 'archived' ? [] : [conversationView(), accepted],
          unreadTotal: 1,
          requestsCount: 0,
          restriction: null,
        }),
      );
      return Promise.resolve(accepted);
    });
    const view = renderMessages();
    fireEvent.click(await screen.findByRole('button', { name: /Message requests/ }));
    await screen.findByRole('list', { name: 'Message requests' });
    // The request is chosen from its list.
    route = { conversationId: 'c-tunde' };
    view.rerender(
      <Providers>
        <MessagesFrame />
      </Providers>,
    );
    const bar = await screen.findByRole('region', { name: 'Tunde Bakare wants to message you' });
    fireEvent.click(within(bar).getByRole('button', { name: 'Accept' }));
    await screen.findByLabelText('Message to Tunde Bakare');
    expect(await screen.findByRole('list', { name: 'Conversations' })).toBeTruthy();
    expect(screen.queryByText('No message requests')).toBeNull();
  });

  it('deletes and blocks after asking, then goes back to the list', async () => {
    withRequest();
    api.decline.mockResolvedValue(undefined);
    push.mockClear();
    renderMessages({ conversationId: 'c-tunde' });
    const bar = await screen.findByRole('region', { name: 'Tunde Bakare wants to message you' });
    fireEvent.click(within(bar).getByRole('button', { name: 'Block' }));
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: /block/i }));
    await waitFor(() => expect(api.decline).toHaveBeenCalledWith('c-tunde', { alsoBlock: true }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/messages'));
  });
});

describe('Messages › files', () => {
  it('sends a chosen photo with its caption and shows it in the thread', async () => {
    const photo = {
      kind: 'image' as const,
      name: 'chart.png',
      contentType: 'image/png',
      sizeBytes: 3,
      width: 400,
      height: 300,
      url: 'https://files.test/chart.png?sig=1',
      downloadUrl: null,
      urlExpiresAt: '2026-12-12T16:00:00.000Z',
    };
    api.sendFile.mockResolvedValue(
      messageView({ id: 'm-file', text: 'The chart', status: 'sent', attachment: photo }),
    );
    renderMessages({ conversationId: 'c-1' });
    const box = await screen.findByLabelText('Message to Sarah Kingsley');
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).not.toBeNull();
    const file = new File(['png'], 'chart.png', { type: 'image/png' });
    fireEvent.change(input!, { target: { files: [file] } });
    expect(await screen.findByText('chart.png')).toBeTruthy();
    fireEvent.change(box, { target: { value: 'The chart' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() =>
      expect(api.sendFile).toHaveBeenCalledWith('c-1', file, { text: 'The chart' }),
    );
    expect(await screen.findByRole('button', { name: 'Open photo chart.png' })).toBeTruthy();
  });

  it('refuses a file that is too large before sending', async () => {
    renderMessages({ conversationId: 'c-1' });
    await screen.findByLabelText('Message to Sarah Kingsley');
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const big = new File(['x'], 'scan.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 51 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByText(/50 MB or less/)).toBeTruthy();
    expect(api.sendFile).not.toHaveBeenCalled();
  });
});
