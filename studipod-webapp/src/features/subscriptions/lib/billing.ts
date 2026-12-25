import { isoDayParts, numericDay } from '@/lib/utilities/date-preferences';
/**
 * Plan & billing: prices, money, dates and card checks. Nothing here is sent anywhere; the
 * billing service doesn't exist yet, so the pages run on sample data (see billing-store).
 * Prices are placeholders until agreed, and every price includes VAT.
 */

export type BillingPeriod = 'monthly' | 'annual';

/** Plus prices in pence, VAT included. */
export const PLUS_PRICE: Record<BillingPeriod, number> = { monthly: 999, annual: 9588 };
/** What a year costs paid monthly, minus the annual price: £24. */
export const ANNUAL_SAVING = PLUS_PRICE.monthly * 12 - PLUS_PRICE.annual;
/** The annual price spread over twelve months: £7.99. */
export const ANNUAL_PER_MONTH = Math.round(PLUS_PRICE.annual / 12);
export const ANNUAL_SAVING_PERCENT = 20;
export const VAT_PERCENT = 20;

export const FREE_LIMITS = { videoMinutes: 60, partnerRequests: 5 } as const;
export const FAIR_USE_HOURS = 50;
export const PREMIUM_YEAR = 2027;
export const PREMIUM_GROUP_SIZE = 6;
/** After a failed renewal: the retry, then the day Plus stops if it fails again. */
export const RETRY_AFTER_DAYS = 3;
export const GRACE_DAYS = 7;
export const BILLING_ERROR_REFERENCE = '7BL3-23';
/** How long a sample payment "takes", so "Confirming your payment…" shows. */
export const PAYMENT_DELAY_MS = 1800;

// Money -------------------------------------------------------------------------------------

const POUNDS = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const WHOLE_POUNDS = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** "£9.99", and whole pounds without pence: "£24", "£0". */
export function formatMoney(pence: number): string {
  return (pence % 100 === 0 ? WHOLE_POUNDS : POUNDS).format(pence / 100);
}

/** A VAT-inclusive total split into its price before VAT and the VAT: £9.99 → £8.33 + £1.66. */
export function splitVat(total: number): { net: number; vat: number } {
  const net = Math.round(total / (1 + VAT_PERCENT / 100));
  return { net, vat: total - net };
}

// Dates (local calendar days, kept as YYYY-MM-DD) --------------------------------------------

export function toDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year!, month! - 1, date!);
}

export function addDays(day: string, days: number): string {
  const date = fromDay(day);
  date.setDate(date.getDate() + days);
  return toDay(date);
}

/** The same day n months later (or the month's last day: 31 Jan + 1 month = 28 Feb). */
export function addMonths(day: string, months: number): string {
  const date = fromDay(day);
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return toDay(target);
}

/** The first day of next month: when Free video minutes reset. */
export function nextMonthStart(day: string): string {
  const date = fromDay(day);
  return toDay(new Date(date.getFullYear(), date.getMonth() + 1, 1));
}

/** The next Monday after a day: when Free partner requests reset. */
export function nextMonday(day: string): string {
  const weekday = fromDay(day).getDay();
  return addDays(day, (8 - weekday) % 7 || 7);
}

const FORMATS = {
  /** 26 Dec 2026 */
  long: { day: 'numeric', month: 'short', year: 'numeric' },
  /** 26 Dec */
  short: { day: 'numeric', month: 'short' },
  /** Mon 30 Nov */
  weekday: { weekday: 'short', day: 'numeric', month: 'short' },
  /** November 2026 */
  month: { month: 'long', year: 'numeric' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * A billing day in words, or in the date format chosen in Settings ("26/12/2026", "26/12",
 * "2026-12-26"). Months ("November 2026") stay words.
 */
export function formatDay(day: string, style: keyof typeof FORMATS): string {
  if (style !== 'month') {
    const numeric = numericDay(isoDayParts(day), { withYear: style === 'long' });
    if (numeric) return numeric;
  }
  return new Intl.DateTimeFormat('en-GB', FORMATS[style]).format(fromDay(day));
}

/** Invoice numbers: SP, the year and month it was issued, then its number (SP-2611-0042). */
export function invoiceNumber(day: string, sequence = 42): string {
  const [year, month] = day.split('-');
  return `SP-${year!.slice(2)}${month}-${String(sequence).padStart(4, '0')}`;
}

// Cards -------------------------------------------------------------------------------------

export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'card';

export const CARD_BRAND_NAMES: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  card: 'Card',
};
export const CARD_BRAND_MARKS: Record<CardBrand, string> = {
  visa: 'VISA',
  mastercard: 'MC',
  amex: 'AMEX',
  card: 'CARD',
};

/**
 * The card number every sample payment is declined with (the test number payment providers
 * use for "card declined"), so the declined state can be tried.
 */
export const DECLINED_TEST_CARD = '4000000000000002';

export function cardDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 19);
}

export function cardBrandOf(digits: string): CardBrand {
  if (/^4/.test(digits)) return 'visa';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(digits)) return 'mastercard';
  return 'card';
}

/** Spaced as printed on the card: 4242 4242 4242 4242, or 3782 822463 10005 for Amex. */
export function formatCardNumber(value: string): string {
  const digits = cardDigits(value);
  if (cardBrandOf(digits) === 'amex') {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)]
      .filter(Boolean)
      .join(' ');
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function passesLuhn(digits: string): boolean {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function isCardNumberValid(value: string): boolean {
  const digits = cardDigits(value);
  const length = cardBrandOf(digits) === 'amex' ? [15, 15] : [13, 19];
  return digits.length >= length[0]! && digits.length <= length[1]! && passesLuhn(digits);
}

/** "0829" or "08 / 29" typed in → "08 / 29". */
export function formatExpiry(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits;
}

/** The month and year of an expiry date, or null unless it's a real month that hasn't passed. */
export function parseExpiry(value: string, today: Date): { month: number; year: number } | null {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 4) return null;
  const month = Number(digits.slice(0, 2));
  const year = 2000 + Number(digits.slice(2));
  if (month < 1 || month > 12) return null;
  const isPast =
    year < today.getFullYear() || (year === today.getFullYear() && month < today.getMonth() + 1);
  return isPast ? null : { month, year };
}

export function isSecurityCodeValid(value: string, brand: CardBrand): boolean {
  return (brand === 'amex' ? /^\d{4}$/ : /^\d{3}$/).test(value);
}

/** "08/29" under a saved card. */
export function formatCardExpiry(month: number, year: number): string {
  return `${String(month).padStart(2, '0')}/${String(year % 100).padStart(2, '0')}`;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
