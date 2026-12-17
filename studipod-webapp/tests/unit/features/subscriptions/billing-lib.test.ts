import { beforeEach, describe, expect, it } from 'vitest';

import {
  ANNUAL_PER_MONTH,
  ANNUAL_SAVING,
  addMonths,
  cardBrandOf,
  formatCardNumber,
  formatDay,
  formatExpiry,
  formatMoney,
  invoiceNumber,
  isCardNumberValid,
  isSecurityCodeValid,
  nextMonday,
  nextMonthStart,
  parseExpiry,
  splitVat,
} from '@/features/subscriptions/lib/billing';
import {
  defaultCard,
  lastDayOfPlus,
  nextCharge,
  useBillingStore,
} from '@/features/subscriptions/lib/billing-store';
import { invoicePdf } from '@/features/subscriptions/lib/invoice-pdf';

const DETAILS = {
  name: 'Daniel Ubani',
  countryCode: 'GB',
  postcode: 'SE1 7EH',
  address: '',
  vatNumber: '',
  email: 'daniel@example.com',
};
const VISA = { brand: 'visa' as const, last4: '4242', expMonth: 8, expYear: 2029 };

describe('billing money and dates', () => {
  it('prices Plus as the design does, VAT included', () => {
    expect(formatMoney(999)).toBe('£9.99');
    expect(formatMoney(ANNUAL_SAVING)).toBe('£24');
    expect(formatMoney(ANNUAL_PER_MONTH)).toBe('£7.99');
    expect(formatMoney(0)).toBe('£0');
    expect(splitVat(999)).toEqual({ net: 833, vat: 166 });
    expect(splitVat(9588)).toEqual({ net: 7990, vat: 1598 });
  });

  it('counts months and resets like a calendar', () => {
    expect(addMonths('2026-11-26', 1)).toBe('2026-12-26');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-11-26', 12)).toBe('2027-11-26');
    expect(nextMonthStart('2026-12-17')).toBe('2027-01-01');
    expect(nextMonday('2026-12-17')).toBe('2026-12-21');
    expect(nextMonday('2026-12-21')).toBe('2026-12-28');
    expect(formatDay('2026-12-26', 'long')).toBe('26 Dec 2026');
    expect(formatDay('2026-11-30', 'weekday')).toBe('Mon 30 Nov');
    expect(invoiceNumber('2026-11-26')).toBe('SP-2611-0042');
  });
});

describe('card checks', () => {
  it('spaces numbers, knows brands and checks the digits', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
    expect(cardBrandOf('5454545454545454')).toBe('mastercard');
    expect(cardBrandOf('2221000000000009')).toBe('mastercard');
    expect(isCardNumberValid('4242 4242 4242 4242')).toBe(true);
    expect(isCardNumberValid('4242 4242 4242 4241')).toBe(false);
    expect(isSecurityCodeValid('123', 'visa')).toBe(true);
    expect(isSecurityCodeValid('123', 'amex')).toBe(false);
  });

  it('accepts only expiry dates that have not passed', () => {
    const today = new Date(2026, 11, 17);
    expect(formatExpiry('0829')).toBe('08 / 29');
    expect(parseExpiry('08 / 29', today)).toEqual({ month: 8, year: 2029 });
    expect(parseExpiry('12 / 26', today)).toEqual({ month: 12, year: 2026 });
    expect(parseExpiry('11 / 26', today)).toBeNull();
    expect(parseExpiry('13 / 29', today)).toBeNull();
  });
});

describe('billing sample store', () => {
  beforeEach(() => {
    useBillingStore.setState({ owner: null });
    useBillingStore.getState().startFor('a@example.com', 'free');
  });

  it('upgrades, switches to annual, cancels and resumes', () => {
    const store = useBillingStore.getState;
    expect(store().subscription).toBeNull();
    store().upgrade({ period: 'monthly', card: VISA, details: DETAILS });
    const plus = store().subscription!;
    expect(plus).toMatchObject({ period: 'monthly', status: 'active', source: 'paid' });
    expect(store().invoices).toHaveLength(1);
    expect(defaultCard(store())?.last4).toBe('4242');

    store().switchToAnnual();
    expect(nextCharge(store().subscription!)).toBe(9588);
    store().keepMonthly();
    expect(nextCharge(store().subscription!)).toBe(999);

    store().cancel();
    expect(store().subscription!.status).toBe('cancelled');
    expect(lastDayOfPlus(store().subscription!)).toBe(
      addMonths(plus.renewsOn, 0).replace(/\d\d$/, (day) =>
        String(Number(day) - 1).padStart(2, '0'),
      ),
    );
    store().resume();
    expect(store().subscription!.status).toBe('active');
  });

  it('keeps only the brand, last four digits and expiry of a card', () => {
    const store = useBillingStore.getState;
    store().upgrade({ period: 'annual', card: VISA, details: DETAILS });
    const added = store().addCard({ ...VISA, brand: 'mastercard', last4: '5454' }, false);
    expect(Object.keys(added).sort()).toEqual(['brand', 'expMonth', 'expYear', 'id', 'last4']);
    expect(defaultCard(store())?.last4).toBe('4242');
    store().makeDefault(added.id);
    expect(defaultCard(store())?.last4).toBe('5454');
  });

  it('starts Plus given by the team with nothing to pay, and starts again for another account', () => {
    useBillingStore.getState().startFor('b@example.com', 'plus');
    expect(useBillingStore.getState().subscription).toMatchObject({ source: 'granted' });
    expect(useBillingStore.getState().cards).toHaveLength(0);
  });

  it('pays a failed renewal and moves the renewal on a month', () => {
    const store = useBillingStore.getState;
    store().showSample('a@example.com', 'paymentFailed', DETAILS);
    const due = store().subscription!;
    expect(due.status).toBe('pastDue');
    expect(store().invoices.map((invoice) => invoice.status)).toEqual(['failed', 'paid']);
    store().payFailedInvoice();
    expect(store().subscription).toMatchObject({
      status: 'active',
      renewsOn: addMonths(due.renewsOn, 1),
    });
    expect(store().invoices.every((invoice) => invoice.status === 'paid')).toBe(true);
  });
});

describe('invoice PDF', () => {
  it('is a one-page PDF with the text in it', () => {
    const bytes = invoicePdf([{ text: 'Invoice SP-2611-0042 (paid) £9.99' }]);
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 1');
    expect(text).toContain('(Invoice SP-2611-0042 \\(paid\\) £9.99) Tj');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});
