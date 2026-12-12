import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  MODERATION_ERROR_CODES,
  type AccountStanding as Standing,
  type ModerationApi,
  type Notice,
} from '@/features/moderation/api';
import {
  createHttpModerationApi,
  standingSchema,
} from '@/features/moderation/api/http-moderation-api';
import { createMockModerationApi } from '@/features/moderation/api/mock-moderation-api';
import { AccountStanding } from '@/features/moderation/components/account-standing';
import { ModerationBanner } from '@/features/moderation/components/moderation-banner';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/account-standing',
}));

const api = {
  standing: vi.fn<ModerationApi['standing']>(),
  markSeen: vi.fn<ModerationApi['markSeen']>(),
  appeal: vi.fn<ModerationApi['appeal']>(),
  tokenDecision: vi.fn<ModerationApi['tokenDecision']>(),
  appealWithToken: vi.fn<ModerationApi['appealWithToken']>(),
} satisfies ModerationApi;

// Moderation talks to the API (not the built-in sample) in these tests.
vi.mock('@/features/moderation/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  moderationSource: () => 'http',
  loadModerationApi: () => Promise.resolve(api),
}));

const BASE = 'http://api.test/api/v1';

function notice(parts: Partial<Notice> = {}): Notice {
  return {
    id: 'd-1',
    kind: 'restrict',
    reasonCategory: 'harassment',
    createdAt: '2026-12-12T10:00:00.000Z',
    endsAt: '2099-12-19T10:00:00.000Z',
    appealBy: '2099-12-26T10:00:00.000Z',
    canAppeal: true,
    appeal: null,
    seenAt: null,
    isChanged: false,
    ...parts,
  };
}

function standing(parts: Partial<Standing> = {}): Standing {
  return {
    restriction: { until: '2099-12-19T10:00:00.000Z', reasonCategory: 'harassment' },
    notices: [notice()],
    reportUpdates: [{ id: 'r-1', at: '2026-12-11T10:00:00.000Z', outcome: 'actionTaken' }],
    ...parts,
  };
}

function renderWith(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  api.standing.mockResolvedValue(standing());
  api.markSeen.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.sessionStorage.clear();
});

describe('moderation contract', () => {
  it('reads decisions, appeals and report outcomes', () => {
    const parsed = standingSchema.parse(
      standing({
        notices: [
          notice({
            appeal: {
              status: 'waiting',
              createdAt: '2026-12-12T11:00:00.000Z',
              answeredAt: null,
            },
          }),
        ],
      }),
    );
    expect(parsed.notices[0]?.appeal?.status).toBe('waiting');
    expect(parsed.reportUpdates[0]?.outcome).toBe('actionTaken');
  });

  it('requires isChanged on a decision', () => {
    const { isChanged: _isChanged, ...withoutFlag } = notice();
    expect(standingSchema.safeParse(standing({ notices: [withoutFlag as Notice] })).success).toBe(
      false,
    );
  });

  it('rejects an unknown decision', () => {
    expect(
      standingSchema.safeParse(standing({ notices: [notice({ kind: 'ban' as never })] })).success,
    ).toBe(false);
  });

  it('calls the public appeal routes without signing in', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              kind: 'suspend',
              reasonCategory: 'spam',
              createdAt: '2026-12-12T10:00:00.000Z',
              appealBy: '2026-12-26T10:00:00.000Z',
              alreadyAppealed: false,
              supportEmail: 'support@studipod.com',
            },
          }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetch);
    const decision = await createHttpModerationApi(BASE).tokenDecision('a b');
    expect(decision.kind).toBe('suspend');
    expect(decision.supportEmail).toBe('support@studipod.com');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/moderation/appeals/by-token?token=a%20b`);
    expect(new Headers(init.headers).has('Authorization')).toBe(false);
  });

  it('sends an appeal for a decision', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ data: notice() }), { status: 201 })),
    );
    vi.stubGlobal('fetch', fetch);
    await createHttpModerationApi(BASE)
      .appeal('d-1', 'I was quoting the guidelines back to them.')
      .catch(() => undefined);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/moderation/appeals`);
    expect(JSON.parse(String(init.body))).toEqual({
      decisionId: 'd-1',
      message: 'I was quoting the guidelines back to them.',
    });
  });
});

describe('mock moderation', () => {
  it('shows a restriction when asked for one, and takes one appeal', async () => {
    vi.useFakeTimers();
    window.sessionStorage.setItem('studipod.mock.moderation', 'restrict');
    const mock = createMockModerationApi();
    const run = async <T,>(promise: Promise<T>) => {
      await vi.runAllTimersAsync();
      return promise;
    };
    const first = await run(mock.standing());
    expect(first.restriction).not.toBeNull();
    const id = first.notices[0]?.id ?? '';
    const appealed = await run(mock.appeal(id, 'Please look at this again.'));
    expect(appealed.appeal?.status).toBe('waiting');
    const again = mock.appeal(id, 'Please look at this again.').catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect((await again) as ApiError).toMatchObject({
      code: MODERATION_ERROR_CODES.alreadyAppealed,
    });
  });
});

describe('notice banner', () => {
  it('shows an unseen decision once, with its details', async () => {
    renderWith(<ModerationBanner />);
    expect(
      await screen.findByText('You can’t send messages until Sat 19 Dec. You can still read them.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See details' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sending messages is paused' });
    expect(within(dialog).getByText('Harassment or bullying')).toBeTruthy();
    expect(within(dialog).getByText('We never share who reported you.')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe(
      '/help/contact',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK, got it' }));
    await waitFor(() => expect(api.markSeen).toHaveBeenCalledWith('d-1'));
  });

  it('stays hidden once seen', async () => {
    api.standing.mockResolvedValue(
      standing({ notices: [notice({ seenAt: '2026-12-12T11:00:00.000Z' })] }),
    );
    renderWith(<ModerationBanner />);
    await waitFor(() => expect(api.standing).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'See details' })).toBeNull();
  });
});

describe('appeal', () => {
  it('asks for enough words, sends, then shows it was sent', async () => {
    api.appeal.mockResolvedValue(
      notice({
        appeal: { status: 'waiting', createdAt: '2026-12-12T12:00:00.000Z', answeredAt: null },
      }),
    );
    renderWith(<ModerationBanner />);
    fireEvent.click(await screen.findByRole('button', { name: 'See details' }));
    const details = await screen.findByRole('dialog', { name: 'Sending messages is paused' });
    fireEvent.click(within(details).getByRole('button', { name: 'Appeal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Appeal this decision' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send appeal' }));
    expect(within(dialog).getByText('Write at least 10 characters.')).toBeTruthy();
    expect(api.appeal).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Why should we look at this again?'), {
      target: { value: '  It was a misunderstanding about the session time.  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send appeal' }));
    await waitFor(() =>
      expect(api.appeal).toHaveBeenCalledWith(
        'd-1',
        'It was a misunderstanding about the session time.',
      ),
    );
    expect(await screen.findByRole('dialog', { name: 'Appeal sent' })).toBeTruthy();
  });

  it('says when the time to appeal has passed', async () => {
    api.appeal.mockRejectedValue(
      new ApiError({ status: 409, code: MODERATION_ERROR_CODES.appealClosed, message: '' }),
    );
    renderWith(<AccountStanding preview="default" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Appeal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Appeal this decision' });
    fireEvent.change(within(dialog).getByLabelText('Why should we look at this again?'), {
      target: { value: 'Please review this decision again.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send appeal' }));
    expect(
      await within(dialog).findByText('The time to appeal this decision has passed.'),
    ).toBeTruthy();
  });
});

describe('Account standing', () => {
  it('lists decisions with their state and your reports’ outcomes', async () => {
    renderWith(<AccountStanding preview="default" />);
    expect(await screen.findByText('Messaging paused')).toBeTruthy();
    expect(screen.getByText('Until Sat 19 Dec')).toBeTruthy();
    expect(screen.getByText('We reviewed a report you sent and took action.')).toBeTruthy();
  });

  it('shows an appeal under review', async () => {
    api.standing.mockResolvedValue(
      standing({
        notices: [
          notice({
            kind: 'warn',
            endsAt: null,
            canAppeal: false,
            appeal: { status: 'waiting', createdAt: '2026-12-12T12:00:00.000Z', answeredAt: null },
          }),
        ],
      }),
    );
    renderWith(<AccountStanding preview="default" />);
    expect(await screen.findByText('Appeal under review')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Appeal' })).toBeNull();
  });

  it('shows a decision an appeal reversed as changed', async () => {
    api.standing.mockResolvedValue(
      standing({
        notices: [
          notice({
            canAppeal: false,
            isChanged: true,
            appeal: {
              status: 'changed',
              createdAt: '2026-12-12T12:00:00.000Z',
              answeredAt: '2026-12-13T12:00:00.000Z',
            },
          }),
        ],
      }),
    );
    renderWith(<AccountStanding preview="default" />);
    expect(await screen.findByText('Decision changed')).toBeTruthy();
    expect(screen.queryByText('Until Sat 19 Dec')).toBeNull();
  });

  it('says the account is in good standing', async () => {
    api.standing.mockResolvedValue({ restriction: null, notices: [], reportUpdates: [] });
    renderWith(<AccountStanding preview="default" />);
    expect(await screen.findByText('Your account is in good standing')).toBeTruthy();
    expect(screen.getByText('No updates on reports you sent in the last 30 days.')).toBeTruthy();
  });
});
