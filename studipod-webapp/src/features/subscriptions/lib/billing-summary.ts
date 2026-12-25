import { create } from 'zustand';

import type { BillingMe } from '../api/contract';
import { needsPayment } from './plan-view';

/** What the app frame shows of the plan (the Upgrade card, the payment banner, Settings). */
export type ShellBilling = {
  planName: string;
  /** Any plan but Free is in force (paid or given by the StudiPod team). */
  isPaid: boolean;
  partnerRequests: { used: number; limit: number | null };
  /** `used` is null while video calls aren't counted. `limit` null: unlimited. */
  videoMinutes: { used: number | null; limit: number | null };
  /** A renewal failed: the card needs updating to keep the plan. */
  needsPayment: boolean;
};

export function shellBillingOf(me: BillingMe): ShellBilling {
  const { partnerRequests, videoMinutes } = me.usage;
  return {
    planName: me.plan.name,
    isPaid: !me.plan.isDefault,
    partnerRequests: { used: partnerRequests.used, limit: partnerRequests.limit },
    videoMinutes: {
      used: videoMinutes.tracked ? videoMinutes.used : null,
      limit: videoMinutes.limit,
    },
    needsPayment: needsPayment(me),
  };
}

type BillingSummaryState = {
  summary: ShellBilling | null;
  setSummary: (summary: ShellBilling | null) => void;
};

/** Filled by BillingSync from `GET /billing/me`; null until it answers (or signed out). */
export const useBillingSummaryStore = create<BillingSummaryState>((set) => ({
  summary: null,
  setSummary: (summary) => set({ summary }),
}));
