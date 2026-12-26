import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
// The chats here are seeded into the Messages store; loading them from the API is
// messages-live.test.tsx's job.
vi.mock('@/features/messaging/components/messages-sync', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  MessagesSync: () => null,
}));

vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/messages/final-frca-sep-2027',
  useParams: () => ({ conversationId: 'final-frca-sep-2027' }),
  useSearchParams: () => new URLSearchParams(),
}));

function renderGroup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <MessagesFrame />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const thread = () => screen.getByRole('region', { name: 'Conversation with Final FRCA, Sep 2027' });
beforeEach(() => {
  registerSampleMessagePeople();
  notifySuccess.mockClear();
  push.mockClear();
  useMessagesStore.setState({
    seed: 'live',
    liveStatus: 'ready',
    conversations: SAMPLE_CONVERSATIONS,
  });
});

// Rendering all of Messages is slow on a busy machine.
describe('a study group chat', { timeout: 20_000 }, () => {
  it('collapses Olivia Grant’s message until Show message', () => {
    renderGroup();
    expect(within(thread()).getByText('You blocked Olivia Grant.')).toBeTruthy();
    expect(within(thread()).queryByText(/paid answers/)).toBeNull();
    fireEvent.click(
      within(thread()).getByRole('button', { name: 'Show message from Olivia Grant' }),
    );
    expect(within(thread()).getByText(/paid answers/)).toBeTruthy();
  });
});
