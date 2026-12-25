import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HelpApi, HelpFeedback } from '@/features/help/api';
import { HelpfulPrompt } from '@/features/settings/components/help/helpful-prompt';
import { messages } from '@/i18n/messages';

const api = vi.hoisted(() => ({ current: null as Partial<HelpApi> | null }));
vi.mock('@/features/help/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadHelpApi: () => Promise.resolve(api.current),
}));
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { error: (content: unknown) => notifyError(content), dismiss: vi.fn() },
}));

const NONE: HelpFeedback = { helpful: null, comment: null, answeredAt: null };
const AT = '2026-12-25T09:00:00.000Z';

function renderPrompt(ui: ReactNode = <HelpfulPrompt slug="video-pause" />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  notifyError.mockClear();
});

describe('Was this helpful?', () => {
  it('saves a yes and thanks the candidate at once', async () => {
    const sendFeedback = vi.fn(async () => ({ helpful: true, comment: null, answeredAt: AT }));
    api.current = { feedback: vi.fn(async () => NONE), sendFeedback };
    renderPrompt();
    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    expect(await screen.findByText('Thanks for letting us know.')).toBeTruthy();
    expect(sendFeedback).toHaveBeenCalledWith('video-pause', { helpful: true });
  });

  it('saves a no, then sends an optional comment', async () => {
    const sendFeedback = vi.fn(async (_slug: string, input: { comment?: string | null }) => ({
      helpful: false,
      comment: input.comment ?? null,
      answeredAt: AT,
    }));
    api.current = { feedback: vi.fn(async () => NONE), sendFeedback };
    renderPrompt();
    fireEvent.click(await screen.findByRole('button', { name: 'No' }));
    const field = await screen.findByLabelText('What was missing? (optional)');
    fireEvent.change(field, { target: { value: '  Nothing about refunds.  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(
      await screen.findByText('Thanks. Your comment helps us improve this article.'),
    ).toBeTruthy();
    expect(sendFeedback).toHaveBeenLastCalledWith('video-pause', {
      helpful: false,
      comment: 'Nothing about refunds.',
    });
  });

  it('shows an earlier answer and lets the candidate change it', async () => {
    api.current = {
      feedback: vi.fn(async () => ({ helpful: true, comment: null, answeredAt: AT })),
      sendFeedback: vi.fn(async () => ({ helpful: false, comment: null, answeredAt: AT })),
    };
    renderPrompt();
    expect(await screen.findByText('Thanks for letting us know.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(await screen.findByLabelText('What was missing? (optional)')).toBeTruthy();
  });

  it('puts the earlier answer back and shows a toast when saving fails', async () => {
    api.current = {
      feedback: vi.fn(async () => NONE),
      sendFeedback: vi.fn(async () => {
        throw new Error('offline');
      }),
    };
    renderPrompt();
    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t save your answer' }),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Yes' })).toBeTruthy();
  });
});
