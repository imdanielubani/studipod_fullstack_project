import { create } from 'zustand';

import {
  GRACE_DAYS,
  PLUS_PRICE,
  RETRY_AFTER_DAYS,
  addDays,
  addMonths,
  invoiceNumber,
  toDay,
  type BillingPeriod,
  type CardBrand,
} from './billing';

/**
 * Plan & billing sample state, in memory only: nothing is sent or saved, and a reload starts
 * again from the signed-in candidate's plan. Card numbers are never kept, only the brand, the
 * last four digits and the expiry, as a payment provider would return them.
 */

export type SavedCard = {
  id: string;
  brand: CardBrand;
  last4: string;
  expMonth: number;
  expYear: number;
};

export type BillingDetails = {
  name: string;
  countryCode: string;
  postcode: string;
  address: string;
  vatNumber: string;
  email: string;
};

export type Invoice = {
  number: string;
  /** The day it was charged (or failed). */
  issuedOn: string;
  period: BillingPeriod;
  amount: number;
  status: 'paid' | 'failed';
  cardId: string;
};

export type Subscription = {
  period: BillingPeriod;
  /** Paid by card, or added to the account by the StudiPod team (nothing to pay). */
  source: 'paid' | 'granted';
  /** The next charge, or the day Plus ends once cancelled. */
  renewsOn: string;
  status: 'active' | 'cancelled' | 'pastDue';
  /** A monthly plan that moves to annual at its next renewal. */
  isSwitchingToAnnual: boolean;
};

/** Sample usage this month and week (from the design; the usage service doesn't exist yet). */
export const SAMPLE_USAGE = { videoMinutes: 42, partnerRequests: 1 } as const;

export type CheckoutCard = Omit<SavedCard, 'id'>;

type BillingState = {
  /** The account the sample belongs to, so another sign-in starts again. */
  owner: string | null;
  subscription: Subscription | null;
  cards: readonly SavedCard[];
  defaultCardId: string | null;
  details: BillingDetails | null;
  invoices: readonly Invoice[];
  isWaitlisted: boolean;
};

type BillingActions = {
  /** Starts again for this account: Free, or Plus given by the team. */
  startFor: (owner: string, plan: 'free' | 'plus') => void;
  /** Design states for `?preview=plus` and `?preview=payment-failed`. */
  showSample: (owner: string, sample: 'plus' | 'paymentFailed', details: BillingDetails) => void;
  upgrade: (input: { period: BillingPeriod; card: CheckoutCard; details: BillingDetails }) => void;
  switchToAnnual: () => void;
  /** Stays monthly after all (before the switch to annual takes effect). */
  keepMonthly: () => void;
  cancel: () => void;
  resume: () => void;
  addCard: (card: CheckoutCard, makeDefault: boolean) => SavedCard;
  makeDefault: (cardId: string) => void;
  saveDetails: (details: BillingDetails) => void;
  /** Pays a failed invoice with the default card. */
  payFailedInvoice: () => void;
  joinWaitlist: () => void;
};

const EMPTY: BillingState = {
  owner: null,
  subscription: null,
  cards: [],
  defaultCardId: null,
  details: null,
  invoices: [],
  isWaitlisted: false,
};

let nextCardNumber = 1;
const cardId = () => `card-${nextCardNumber++}`;

const SAMPLE_CARD: CheckoutCard = { brand: 'visa', last4: '4242', expMonth: 8, expYear: 2029 };

function paidPlus(today: string, details: BillingDetails): Omit<BillingState, 'owner'> {
  const card = { ...SAMPLE_CARD, id: cardId() };
  return {
    subscription: {
      period: 'monthly',
      source: 'paid',
      renewsOn: addMonths(today, 1),
      status: 'active',
      isSwitchingToAnnual: false,
    },
    cards: [card],
    defaultCardId: card.id,
    details,
    invoices: [
      {
        number: invoiceNumber(today),
        issuedOn: today,
        period: 'monthly',
        amount: PLUS_PRICE.monthly,
        status: 'paid',
        cardId: card.id,
      },
    ],
    isWaitlisted: false,
  };
}

/** A renewal that failed today: last month's invoice was paid, today's wasn't. */
function failedRenewal(today: string, details: BillingDetails): Omit<BillingState, 'owner'> {
  const lastMonth = addMonths(today, -1);
  const plus = paidPlus(lastMonth, details);
  const card = plus.cards[0]!;
  return {
    ...plus,
    subscription: { ...plus.subscription!, renewsOn: today, status: 'pastDue' },
    invoices: [
      {
        number: invoiceNumber(today),
        issuedOn: today,
        period: 'monthly',
        amount: PLUS_PRICE.monthly,
        status: 'failed',
        cardId: card.id,
      },
      ...plus.invoices,
    ],
  };
}

export const useBillingStore = create<BillingState & BillingActions>((set, get) => ({
  ...EMPTY,

  startFor: (owner, plan) => {
    if (get().owner === owner) return;
    set({
      ...EMPTY,
      owner,
      subscription:
        plan === 'plus'
          ? {
              period: 'monthly',
              source: 'granted',
              renewsOn: '',
              status: 'active',
              isSwitchingToAnnual: false,
            }
          : null,
    });
  },

  showSample: (owner, sample, details) => {
    const today = toDay(new Date());
    set({
      owner,
      ...(sample === 'plus' ? paidPlus(today, details) : failedRenewal(today, details)),
    });
  },

  upgrade: ({ period, card, details }) => {
    const today = toDay(new Date());
    const saved = { ...card, id: cardId() };
    set((state) => ({
      subscription: {
        period,
        source: 'paid',
        renewsOn: addMonths(today, period === 'annual' ? 12 : 1),
        status: 'active',
        isSwitchingToAnnual: false,
      },
      cards: [saved, ...state.cards],
      defaultCardId: saved.id,
      details,
      invoices: [
        {
          number: invoiceNumber(today, 42 + state.invoices.length),
          issuedOn: today,
          period,
          amount: PLUS_PRICE[period],
          status: 'paid',
          cardId: saved.id,
        },
        ...state.invoices,
      ],
    }));
  },

  switchToAnnual: () =>
    set((state) =>
      state.subscription
        ? { subscription: { ...state.subscription, isSwitchingToAnnual: true } }
        : {},
    ),

  keepMonthly: () =>
    set((state) =>
      state.subscription
        ? { subscription: { ...state.subscription, isSwitchingToAnnual: false } }
        : {},
    ),

  cancel: () =>
    set((state) =>
      state.subscription
        ? {
            subscription: {
              ...state.subscription,
              status: 'cancelled',
              isSwitchingToAnnual: false,
            },
          }
        : {},
    ),

  resume: () =>
    set((state) =>
      state.subscription ? { subscription: { ...state.subscription, status: 'active' } } : {},
    ),

  addCard: (card, makeDefault) => {
    const saved = { ...card, id: cardId() };
    set((state) => ({
      cards: makeDefault ? [saved, ...state.cards] : [...state.cards, saved],
      defaultCardId: makeDefault || !state.defaultCardId ? saved.id : state.defaultCardId,
    }));
    return saved;
  },

  makeDefault: (id) => set({ defaultCardId: id }),

  saveDetails: (details) => set({ details }),

  payFailedInvoice: () =>
    set((state) => {
      if (!state.subscription || state.subscription.status !== 'pastDue') return {};
      const paidWith = state.defaultCardId ?? state.invoices[0]?.cardId ?? '';
      return {
        subscription: {
          ...state.subscription,
          status: 'active',
          renewsOn: addMonths(state.subscription.renewsOn, 1),
        },
        invoices: state.invoices.map((invoice) =>
          invoice.status === 'failed' ? { ...invoice, status: 'paid', cardId: paidWith } : invoice,
        ),
      };
    }),

  joinWaitlist: () => set({ isWaitlisted: true }),
}));

/** Selectors and figures the pages share. */
export function defaultCard(state: BillingState): SavedCard | null {
  return state.cards.find((card) => card.id === state.defaultCardId) ?? null;
}

export function lastDayOfPlus(subscription: Subscription): string {
  return addDays(subscription.renewsOn, -1);
}

export function retryDay(subscription: Subscription): string {
  return addDays(subscription.renewsOn, RETRY_AFTER_DAYS);
}

export function graceEnds(subscription: Subscription): string {
  return addDays(subscription.renewsOn, GRACE_DAYS);
}

/** The next charge: the annual price once a switch to annual takes effect. */
export function nextCharge(subscription: Subscription): number {
  return subscription.isSwitchingToAnnual ? PLUS_PRICE.annual : PLUS_PRICE[subscription.period];
}
