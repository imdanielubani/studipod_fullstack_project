import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MODERATION_ERROR_CODES, type ModerationApi } from '@/features/moderation/api';
import { PublicAppeal } from '@/features/moderation/components/public-appeal';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/appeal',
}));

const api = {
  standing: vi.fn<ModerationApi['standing']>(),
  markSeen: vi.fn<ModerationApi['markSeen']>(),
  appeal: vi.fn<ModerationApi['appeal']>(),
  tokenDecision: vi.fn<ModerationApi['tokenDecision']>(),
  appealWithToken: vi.fn<ModerationApi['appealWithToken']>(),
} satisfies ModerationApi;

vi.mock('@/features/moderation/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadModerationApi: () => Promise.resolve(api),
}));

const DECISION = {
  kind: 'suspend' as const,
  reasonCategory: 'harassment' as const,
  createdAt: '2026-12-12T10:00:00.000Z',
  appealBy: '2099-12-26T10:00:00.000Z',
  alreadyAppealed: false,
  supportEmail: 'help@example.com',
};

function renderPage(token: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        <PublicAppeal token={token} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
});

describe('public appeal page', () => {
  it('shows the decision and sends the appeal with the token', async () => {
    api.tokenDecision.mockResolvedValue(DECISION);
    api.appealWithToken.mockResolvedValue(undefined);
    renderPage('tok-1');
    expect(await screen.findByText('Account suspended')).toBeTruthy();
    expect(screen.getByText('Harassment or bullying')).toBeTruthy();
    expect(screen.getByText('12 December 2026')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Why should we look at this again?'), {
      target: { value: 'My account was used by someone else that evening.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send appeal' }));
    await waitFor(() =>
      expect(api.appealWithToken).toHaveBeenCalledWith(
        'tok-1',
        'My account was used by someone else that evening.',
      ),
    );
    expect(await screen.findByRole('heading', { name: 'Appeal sent' })).toBeTruthy();
  });

  it('offers support by email next to the form, since people here can’t log in', async () => {
    api.tokenDecision.mockResolvedValue(DECISION);
    renderPage('tok-1');
    const link = await screen.findByRole('link', { name: 'help@example.com' });
    expect(link.getAttribute('href')).toBe('mailto:help@example.com');
  });

  it('says a link without a token no longer works', () => {
    renderPage(null);
    expect(screen.getByRole('heading', { name: 'This link no longer works' })).toBeTruthy();
    expect(api.tokenDecision).not.toHaveBeenCalled();
  });

  it('says an unknown link no longer works and offers the support address it came with', async () => {
    api.tokenDecision.mockRejectedValue(
      new ApiError({
        status: 400,
        code: MODERATION_ERROR_CODES.invalidToken,
        message: '',
        meta: { supportEmail: 'help@example.com' },
      }),
    );
    renderPage('nope');
    expect(await screen.findByRole('heading', { name: 'This link no longer works' })).toBeTruthy();
    expect(screen.getByText('Need help? Email our support team at help@example.com.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe(
      'mailto:help@example.com',
    );
  });

  it('falls back to replying to the email when no address is known', () => {
    renderPage(null);
    expect(screen.getByText('Need help? Reply to the email we sent you.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Contact support' })).toBeNull();
  });

  it('says an appeal was already sent', async () => {
    api.tokenDecision.mockResolvedValue({ ...DECISION, alreadyAppealed: true });
    renderPage('tok-1');
    expect(await screen.findByRole('heading', { name: 'You’ve already appealed' })).toBeTruthy();
  });

  it('says the time to appeal has passed', async () => {
    api.tokenDecision.mockResolvedValue({ ...DECISION, appealBy: '2020-01-01T00:00:00.000Z' });
    renderPage('tok-1');
    expect(
      await screen.findByRole('heading', { name: 'The time to appeal has passed' }),
    ).toBeTruthy();
  });

  it('moves to the closed state when the time ran out while open', async () => {
    api.tokenDecision.mockResolvedValue(DECISION);
    api.appealWithToken.mockRejectedValue(
      new ApiError({ status: 409, code: MODERATION_ERROR_CODES.appealClosed, message: '' }),
    );
    renderPage('tok-1');
    fireEvent.change(await screen.findByLabelText('Why should we look at this again?'), {
      target: { value: 'Please look at this decision again.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send appeal' }));
    expect(
      await screen.findByRole('heading', { name: 'The time to appeal has passed' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe(
      'mailto:help@example.com',
    );
  });

  it('moves to the used state when the appeal was sent from elsewhere', async () => {
    api.tokenDecision.mockResolvedValue(DECISION);
    api.appealWithToken.mockRejectedValue(
      new ApiError({ status: 409, code: MODERATION_ERROR_CODES.alreadyAppealed, message: '' }),
    );
    renderPage('tok-1');
    fireEvent.change(await screen.findByLabelText('Why should we look at this again?'), {
      target: { value: 'Please look at this decision again.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send appeal' }));
    expect(await screen.findByRole('heading', { name: 'You’ve already appealed' })).toBeTruthy();
  });
});
