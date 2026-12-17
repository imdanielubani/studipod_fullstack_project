import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MessagesFrame } from '@/features/messaging/components/messages-frame';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { SAMPLE_CONVERSATIONS } from '@/features/messaging/lib/sample-messages';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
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
const lastToast = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description: string } | undefined;
const isListed = () =>
  useMessagesStore.getState().conversations.some((entry) => entry.id === 'final-frca-sep-2027');

async function openGroupInfo() {
  fireEvent.click(within(thread()).getAllByRole('button', { name: 'Conversation options' })[0]!);
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Group info' }));
  return screen.findByRole('dialog', { name: 'Final FRCA, Sep 2027' });
}

beforeEach(() => {
  notifySuccess.mockClear();
  push.mockClear();
  useMessagesStore.setState({ mode: 'sample', seed: null, conversations: SAMPLE_CONVERSATIONS });
});

// Rendering all of Messages is slow on a busy machine.
describe('the sample study group chat', { timeout: 20_000 }, () => {
  it('asks before leaving the group', async () => {
    renderGroup();
    fireEvent.click(within(await openGroupInfo()).getByRole('button', { name: 'Leave group' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Leave Final FRCA, Sep 2027?' });
    expect(isListed()).toBe(true);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Leave group' }));
    await waitFor(() => expect(isListed()).toBe(false));
    expect(lastToast()?.title).toBe('You left Final FRCA, Sep 2027');
    expect(push).toHaveBeenCalledWith('/messages');
  });

  it('reports the group with a reason', async () => {
    renderGroup();
    fireEvent.click(within(await openGroupInfo()).getByRole('button', { name: 'Report group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Report this group' });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Spam/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Report sent'));
    expect(lastToast()?.description).toBe('Thanks. Our team will review Final FRCA, Sep 2027.');
    expect(isListed()).toBe(true);
  });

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
