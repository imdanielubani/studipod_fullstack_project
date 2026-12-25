import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthShell } from '@/features/authentication/components/auth-shell';
import {
  fetchPublicSupportEmail,
  PUBLIC_SUPPORT_ENDPOINT,
} from '@/features/marketing/api/public-support';
import { HowItWorksPage } from '@/features/marketing/components/how-it-works-page';
import { PricingPage } from '@/features/marketing/components/pricing-page';
import { messages } from '@/i18n/messages';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/login',
}));

function renderPage(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const respond = (body: unknown) =>
  vi.fn(
    async (..._args: unknown[]) =>
      new Response(JSON.stringify({ data: body }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  );

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.test/api/v1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('How it works', () => {
  it('lists the steps and the support email from the API', async () => {
    const fetchMock = respond({ supportEmail: 'help@studipod.com' });
    vi.stubGlobal('fetch', fetchMock);
    renderPage(<HowItWorksPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'How StudiPod works' })).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByRole('heading', { name: /Find study partners/ })).toBeTruthy();
    const link = await screen.findByRole('link', { name: 'help@studipod.com' });
    expect(link.getAttribute('href')).toBe('mailto:help@studipod.com');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      `https://api.example.test/api/v1${PUBLIC_SUPPORT_ENDPOINT}`,
    );
    expect(document.getElementById('help')).toBeTruthy();
  });

  it('points to Help & support when the address is hidden', async () => {
    vi.stubGlobal('fetch', respond({ supportEmail: '' }));
    renderPage(<HowItWorksPage />);
    expect(await screen.findByText(/open Help & support to contact us/)).toBeTruthy();
  });

  it('never mentions video calls or billing dates', () => {
    vi.stubGlobal('fetch', respond({ supportEmail: '' }));
    const { container } = renderPage(<HowItWorksPage />);
    expect(container.textContent).not.toMatch(/video|billing|—/i);
  });
});

const LIMITS = {
  partnerRequestsPerWeek: null,
  studyGroupsMax: 3,
  videoMinutesPerMonth: null,
  videoFairUseHours: 40,
  prioritySupport: true,
  groupMockSize: null,
  examinerPractice: false,
};
const plan = (extra: Record<string, unknown>) => ({
  id: String(extra.key),
  description: '',
  badge: null,
  comingSoonLabel: null,
  position: 0,
  isVisible: true,
  isDefault: false,
  forSale: true,
  prices: { month: null, year: null },
  yearlySavingCents: null,
  yearlySavingPercent: null,
  limits: LIMITS,
  features: [],
  ...extra,
});
const PLANS = {
  plans: [
    plan({
      key: 'free',
      name: 'Free',
      isDefault: true,
      forSale: false,
      features: ['5 partner requests a week'],
    }),
    plan({
      key: 'plus',
      name: 'Plus',
      badge: 'Most popular',
      prices: {
        month: { amountCents: 999, currency: 'usd' },
        year: { amountCents: 9600, currency: 'usd' },
      },
      yearlySavingPercent: 20,
      features: ['Unlimited partner requests'],
    }),
    plan({ key: 'pro', name: 'Pro', comingSoonLabel: 'Coming in 2027', forSale: false }),
    plan({ key: 'hidden', name: 'Hidden', isVisible: false }),
  ],
  settings: {
    currency: 'usd',
    showYearly: true,
    trialDays: 7,
    paymentsEnabled: true,
    supportEmail: 'help@studipod.com',
  },
};

describe('Pricing', () => {
  it('leads to sign up and log in', () => {
    vi.stubGlobal('fetch', respond(PLANS));
    renderPage(<PricingPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Plans and prices' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Create your free account' }).getAttribute('href'),
    ).toBe('/signup');
    expect(screen.getByRole('link', { name: 'Log in to your account' }).getAttribute('href')).toBe(
      '/login',
    );
  });

  it('shows the visible plans from the API in US dollars', async () => {
    const fetchMock = respond(PLANS);
    vi.stubGlobal('fetch', fetchMock);
    renderPage(<PricingPage />);
    expect(await screen.findByRole('heading', { level: 3, name: 'Plus' })).toBeTruthy();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://api.example.test/api/v1/billing/plans',
    );
    expect(screen.getByText('$9.99 a month')).toBeTruthy();
    expect(screen.getByText('or $96 a year, save 20%')).toBeTruthy();
    expect(screen.getByText('Most popular')).toBeTruthy();
    expect(screen.getByText('Unlimited partner requests')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Free' })).toBeTruthy();
    expect(screen.getByText('Coming in 2027')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Hidden' })).toBeNull();
    expect(
      screen.getByText(/Prices are in US dollars, wherever you live\. .*7-day free trial/),
    ).toBeTruthy();
  });
});

describe('fetchPublicSupportEmail', () => {
  it('is null without an API address', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    await expect(fetchPublicSupportEmail()).resolves.toBeNull();
  });
});

describe('sign-in page links', () => {
  it('lead to How it works, Pricing, Help and the legal pages', () => {
    renderPage(
      <AuthShell>
        <p>Form</p>
      </AuthShell>,
    );
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).not.toContain('#');
    expect(hrefs).toEqual(
      expect.arrayContaining([
        '/how-it-works',
        '/pricing',
        '/how-it-works#help',
        '/legal/terms',
        '/legal/privacy',
      ]),
    );
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'Help' }).getAttribute('href')).toBe(
      '/how-it-works#help',
    );
  });
});
