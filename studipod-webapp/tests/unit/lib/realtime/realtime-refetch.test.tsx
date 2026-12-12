import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ModerationApi } from '@/features/moderation/api';
import { StandingSync } from '@/features/moderation/components/standing-sync';
import { useAccountStanding } from '@/features/moderation/hooks/use-moderation';
import { DEFAULT_BOOKING_RULES, type SessionsApi } from '@/features/sessions/api';
import { SessionsBadgeSync } from '@/features/sessions/components/sessions-sync';
import { messages } from '@/i18n/messages';
import { dispatchRealtime } from '@/lib/realtime';

const moderation = { standing: vi.fn<ModerationApi['standing']>() };
vi.mock('@/features/moderation/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  moderationSource: () => 'http',
  loadModerationApi: () => Promise.resolve(moderation),
}));

const sessions = { overview: vi.fn<SessionsApi['overview']>() };
vi.mock('@/features/sessions/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sessionsSource: () => 'http',
  loadSessionsApi: () => Promise.resolve(sessions),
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

/** What shows your standing (the banner, Account standing), next to the app frame's sync. */
function Standing() {
  useAccountStanding();
  return <StandingSync />;
}

beforeEach(() => {
  moderation.standing.mockReset().mockResolvedValue({
    restriction: null,
    notices: [],
    reportUpdates: [],
  });
  sessions.overview.mockReset().mockResolvedValue({
    upcoming: [],
    incoming: [],
    sent: [],
    history: [],
    settings: DEFAULT_BOOKING_RULES,
    weekly: { used: 0, limit: 10, resetsAt: '2026-12-14T00:00:00.000Z' },
  });
});

describe('refetch on socket events', () => {
  it('loads the sessions again on session:updated', async () => {
    render(<SessionsBadgeSync />, { wrapper: Providers });
    await waitFor(() => expect(sessions.overview).toHaveBeenCalledTimes(1));
    act(() => dispatchRealtime('session:updated', { sessionId: 's-1' }));
    await waitFor(() => expect(sessions.overview).toHaveBeenCalledTimes(2));
  });

  it('loads the account standing again on standing:updated', async () => {
    render(<Standing />, { wrapper: Providers });
    await waitFor(() => expect(moderation.standing).toHaveBeenCalledTimes(1));
    act(() => dispatchRealtime('standing:updated', {}));
    await waitFor(() => expect(moderation.standing).toHaveBeenCalledTimes(2));
  });
});
