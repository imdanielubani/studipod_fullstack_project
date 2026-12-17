import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Partner, PartnersApi } from '@/features/matching/api';
import type { MessagesApi } from '@/features/messaging/api';
import { NewMessageDialog } from '@/features/messaging/components/new-message-dialog';
import { messages } from '@/i18n/messages';

const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: (content: unknown) => notifyError(content), dismiss: vi.fn() },
}));

const messagesApi = { start: vi.fn<MessagesApi['start']>() };
vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  messagesSource: () => 'http',
  loadMessagesApi: () => Promise.resolve(messagesApi),
}));

const partnersApi = { listPartners: vi.fn<PartnersApi['listPartners']>() };
vi.mock('@/features/matching/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadPartnersApi: () => Promise.resolve(partnersApi),
}));

const partner = (id: string, name: string, since: string): Partner => ({
  id,
  name,
  firstName: name.split(' ')[0] ?? name,
  initials: name
    .split(' ')
    .map((part) => part[0])
    .join(''),
  photoUrl: null,
  profession: 'Nurse',
  city: 'Lagos',
  examName: null,
  exams: [],
  since,
  sessions: 0,
  isOnline: false,
  lastSeenAt: null,
  presenceVisible: false,
});

function renderDialog(onStart = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <NewMessageDialog open conversations={[]} isLive onCancel={vi.fn()} onStart={onStart} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return onStart;
}

const start = () => screen.getByRole('button', { name: 'Start conversation' });

beforeEach(() => {
  messagesApi.start.mockReset();
  partnersApi.listPartners.mockReset();
  notifyError.mockClear();
  partnersApi.listPartners.mockResolvedValue([
    partner('u-1', 'Amara Okafor', '2026-11-01T09:00:00.000Z'),
    partner('u-2', 'Chidi Obi', '2026-12-10T09:00:00.000Z'),
  ]);
});

describe('New message › partners without a conversation', () => {
  it('lists every partner, the newest connection first, and starts the conversation', async () => {
    messagesApi.start.mockResolvedValue({ id: 'c-9' } as Awaited<ReturnType<MessagesApi['start']>>);
    const onStart = renderDialog();
    const options = await screen.findAllByRole('radio');
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Chidi Obi'),
      expect.stringContaining('Amara Okafor'),
    ]);

    fireEvent.click(screen.getByRole('radio', { name: /Amara Okafor/ }));
    fireEvent.click(start());
    await waitFor(() => expect(onStart).toHaveBeenCalledWith('c-9'));
    expect(messagesApi.start).toHaveBeenCalledWith('u-1');
  });

  it('says so and lets them try again when it could not be started', async () => {
    messagesApi.start.mockRejectedValue(new Error('offline'));
    const onStart = renderDialog();
    fireEvent.click(await screen.findByRole('radio', { name: /Chidi Obi/ }));
    fireEvent.click(start());
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(onStart).not.toHaveBeenCalled();
    expect(start().hasAttribute('disabled')).toBe(false);
  });

  it('shows each partner’s status, and nothing for someone who hides it', async () => {
    partnersApi.listPartners.mockResolvedValue([
      { ...partner('u-1', 'Amara Okafor', '2026-11-01T09:00:00.000Z'), presenceVisible: true },
      {
        ...partner('u-2', 'Chidi Obi', '2026-12-10T09:00:00.000Z'),
        isOnline: true,
        presenceVisible: true,
      },
      partner('u-3', 'Grace Adeyemi', '2026-10-01T09:00:00.000Z'),
    ]);
    renderDialog();
    expect((await screen.findByRole('radio', { name: /Chidi Obi/ })).textContent).toContain(
      'Online',
    );
    expect(screen.getByRole('radio', { name: /Amara Okafor/ }).textContent).toContain('Offline');
    const grace = screen.getByRole('radio', { name: /Grace Adeyemi/ }).textContent ?? '';
    expect(grace).not.toContain('Offline');
    expect(grace).not.toContain('Online');
  });
});
