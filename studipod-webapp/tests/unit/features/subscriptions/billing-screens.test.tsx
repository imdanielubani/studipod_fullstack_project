import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as BillingModule from '@/features/subscriptions/api';
import type { BillingApi } from '@/features/subscriptions/api/contract';
import {
  CheckoutCancelled,
  CheckoutSuccess,
} from '@/features/subscriptions/components/checkout-result';
import { ComparePlans } from '@/features/subscriptions/components/compare-plans';
import { InvoicePage } from '@/features/subscriptions/components/invoice-page';
import { PlanBilling } from '@/features/subscriptions/components/plan-billing';
import { UsageCard } from '@/features/subscriptions/components/plan-cards';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

import { FREE_ME, INVOICE, PLUS_ME, SETTINGS, fakeBillingApi } from './fixtures/billing-fixtures';

let api: BillingApi = fakeBillingApi();
let search = '';

vi.mock('@/features/subscriptions/api', async (importOriginal) => ({
  ...(await importOriginal<typeof BillingModule>()),
  loadBillingApi: () => Promise.resolve(api),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/plan-and-billing',
  useSearchParams: () => new URLSearchParams(search),
}));

const assign = vi.fn();

function renderPage(ui: ReactNode) {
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
  api = fakeBillingApi();
  search = '';
  assign.mockClear();
  vi.spyOn(window, 'location', 'get').mockReturnValue({
    ...window.location,
    assign,
  } as Location);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Usage', () => {
  it('shows used of limit, Unlimited, and video as on its way with no used number', () => {
    renderPage(<UsageCard usage={FREE_ME.usage} />);
    expect(screen.getByText('1 of 5 this week')).toBeTruthy();
    expect(screen.getByText('Not on this plan')).toBeTruthy();
    expect(screen.getByText('60 minutes a month')).toBeTruthy();
    expect(screen.getByText(/Video calls are on their way/)).toBeTruthy();
    expect(screen.queryByRole('meter', { name: 'Video minutes' })).toBeNull();
  });

  it('says Unlimited on a plan without a weekly request limit', () => {
    renderPage(<UsageCard usage={PLUS_ME.usage} />);
    expect(screen.getByText('Unlimited')).toBeTruthy();
    expect(screen.getByText('3 sent this week')).toBeTruthy();
    expect(screen.getByText('Unlimited · fair use up to 50 hours a month')).toBeTruthy();
  });
});

describe('Plan & billing', () => {
  it('shows Plus from the API, and Manage payment method opens the Stripe portal', async () => {
    const openPortal = vi.fn().mockResolvedValue({ url: 'https://billing.stripe.com/p/s_1' });
    api = fakeBillingApi({
      me: () => Promise.resolve(PLUS_ME),
      openPortal,
      invoices: () =>
        Promise.resolve({ items: [INVOICE], page: 1, pageSize: 20, total: 1, totalPages: 1 }),
    });
    renderPage(<PlanBilling />);
    expect(await screen.findByText(/\$9\.99 \/ month · renews on/)).toBeTruthy();
    const invoices = await screen.findByRole('region', { name: 'Invoices' });
    expect(within(invoices).getAllByText('SP-0001').length).toBeGreaterThan(0);
    expect(
      within(invoices)
        .getByRole('link', { name: 'Download invoice SP-0001 as a PDF (opens in a new tab)' })
        .getAttribute('href'),
    ).toBe(INVOICE.invoicePdfUrl);

    fireEvent.click(screen.getAllByRole('button', { name: 'Manage payment method' })[0]!);
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://billing.stripe.com/p/s_1'));
  });

  it('shows the error state with Try again when the plan cannot load', async () => {
    api = fakeBillingApi({
      me: () => Promise.reject(new ApiError({ status: 500, code: 'X', message: 'x' })),
    });
    renderPage(<PlanBilling />);
    // A server error is asked once more (after about a second) before the error shows.
    expect(
      await screen.findByText('We couldn’t load your plan and billing', {}, { timeout: 4_000 }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('Compare plans', () => {
  it('lists the plans from the API in US dollars and starts Stripe Checkout', async () => {
    const startCheckout = vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/c/s_1' });
    api = fakeBillingApi({ startCheckout });
    renderPage(<ComparePlans />);
    expect(await screen.findByText('$9.99')).toBeTruthy();
    expect(screen.getByText('Coming in 2027')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly · save 20%' }));
    expect(screen.getByText('$7.99')).toBeTruthy();
    expect(screen.getByText('$95.88 billed yearly · save $24')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Upgrade to Plus' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/s_1'));
    expect(startCheckout).toHaveBeenCalledWith({ planKey: 'plus', interval: 'year' });
  });

  it('says payments are not set up instead of starting a checkout', async () => {
    const startCheckout = vi.fn();
    api = fakeBillingApi({
      plans: () =>
        fakeBillingApi()
          .plans()
          .then((data) => ({ ...data, settings: { ...SETTINGS, paymentsEnabled: false } })),
      startCheckout,
    });
    renderPage(<ComparePlans />);
    expect(await screen.findByText('Payments aren’t set up yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade to Plus' }));
    expect(startCheckout).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('After checkout', () => {
  it('confirms the session and welcomes them to the plan', async () => {
    search = 'session_id=cs_test_1';
    const syncCheckout = vi.fn().mockResolvedValue({ ...PLUS_ME, checkoutStatus: 'complete' });
    api = fakeBillingApi({ syncCheckout });
    renderPage(<CheckoutSuccess />);
    expect(screen.getByText('Confirming your payment…')).toBeTruthy();
    expect(await screen.findByText('Welcome to Plus')).toBeTruthy();
    expect(syncCheckout).toHaveBeenCalledWith('cs_test_1');
  });

  it('keeps checking while Stripe is still confirming, then shows success', async () => {
    search = 'session_id=cs_test_2';
    api = fakeBillingApi({
      syncCheckout: () => Promise.resolve({ ...FREE_ME, checkoutStatus: 'complete' }),
      me: () => Promise.resolve(PLUS_ME),
    });
    renderPage(<CheckoutSuccess />);
    expect(await screen.findByText('We’re still confirming your payment')).toBeTruthy();
    expect(await screen.findByText('Welcome to Plus', {}, { timeout: 5_000 })).toBeTruthy();
  });

  it('says an expired checkout charged nothing', async () => {
    search = 'session_id=cs_test_3';
    api = fakeBillingApi({
      syncCheckout: () => Promise.resolve({ ...FREE_ME, checkoutStatus: 'expired' }),
    });
    renderPage(<CheckoutSuccess />);
    expect(await screen.findByText('This checkout expired')).toBeTruthy();
  });

  it('shows the error state without a session, or when the session is not theirs', async () => {
    const { unmount } = renderPage(<CheckoutSuccess />);
    expect(screen.getByText('We couldn’t confirm your payment')).toBeTruthy();
    unmount();

    search = 'session_id=cs_other';
    api = fakeBillingApi({
      syncCheckout: () =>
        Promise.reject(
          new ApiError({ status: 404, code: 'billing.subscription_not_found', message: 'x' }),
        ),
    });
    renderPage(<CheckoutSuccess />);
    expect(await screen.findByText('We couldn’t confirm your payment')).toBeTruthy();
  });

  it('says nothing was charged after leaving checkout', () => {
    renderPage(<CheckoutCancelled />);
    expect(screen.getByText(/Nothing was charged/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to plans' }).getAttribute('href')).toBe(
      '/settings/plan-and-billing/plans',
    );
  });
});

describe('Invoice', () => {
  it('links to Stripe’s invoice page and PDF', async () => {
    api = fakeBillingApi({ invoice: () => Promise.resolve(INVOICE) });
    renderPage(<InvoicePage id="in_1" />);
    expect((await screen.findAllByText('SP-0001')).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Download PDF' }).getAttribute('href')).toBe(
      INVOICE.invoicePdfUrl,
    );
    expect(screen.getByRole('link', { name: 'View invoice' }).getAttribute('href')).toBe(
      INVOICE.hostedInvoiceUrl,
    );
    expect(screen.getByText('$9.99')).toBeTruthy();
  });

  it('says when the invoice is not theirs', async () => {
    api = fakeBillingApi({
      invoice: () =>
        Promise.reject(
          new ApiError({ status: 404, code: 'billing.payment_not_found', message: 'x' }),
        ),
    });
    renderPage(<InvoicePage id="in_x" />);
    expect(await screen.findByText('We couldn’t find that invoice')).toBeTruthy();
  });
});
