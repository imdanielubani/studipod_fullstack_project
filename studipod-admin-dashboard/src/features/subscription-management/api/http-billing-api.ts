import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  BILLING_ENDPOINTS as E,
  adminPlanSchema,
  billingChallengeSchema,
  billingSettingsSchema,
  entitlementsSchema,
  overridePageSchema,
  overrideRowSchema,
  overviewSchema,
  paymentDetailSchema,
  planListSchema,
  refundStartedSchema,
  subscriptionDetailSchema,
  subscriptionPageSchema,
  transactionPageSchema,
  userBillingSchema,
  type BillingApi,
} from './contract';

type Method = 'POST' | 'PUT' | 'PATCH';

/** BillingApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpBillingApi(http: HttpClient): BillingApi {
  // The client's response type is conditional on the schema; with a schema it's always the data.
  const get = <S extends z.ZodType>(path: string, schema: S) =>
    http.request(path, { authenticated: true, schema }) as Promise<z.infer<S>>;
  const write = <S extends z.ZodType>(method: Method, path: string, schema: S, body?: object) =>
    http.request(path, { method, authenticated: true, body, schema }) as Promise<z.infer<S>>;

  return {
    getOverview: () => get(E.overview, overviewSchema),
    listPlans: () => get(E.plans, planListSchema),
    getPlan: (id) => get(E.plan(id), adminPlanSchema),
    createPlan: (input) => write('POST', E.plans, adminPlanSchema, input),
    updatePlan: (id, input) => write('PATCH', E.plan(id), adminPlanSchema, input),
    reorderPlans: (planIds) => write('PUT', E.planOrder, planListSchema, { planIds }),
    listSubscriptions: (query) => get(E.subscriptions(query), subscriptionPageSchema),
    getSubscription: (id) => get(E.subscription(id), subscriptionDetailSchema),
    cancelSubscription: (id, reason) =>
      write('POST', E.cancelSubscription(id), subscriptionDetailSchema, { reason }),
    resumeSubscription: (id, reason) =>
      write('POST', E.resumeSubscription(id), subscriptionDetailSchema, { reason }),
    listTransactions: (query) => get(E.transactions(query), transactionPageSchema),
    getPayment: (paymentId) => get(E.payment(paymentId), paymentDetailSchema),
    startRefund: async (paymentId, input) =>
      (await write('POST', E.refund(paymentId), refundStartedSchema, input)).challenge,
    confirmChallenge: (challengeId, code) =>
      write('POST', E.confirmChallenge(challengeId), paymentDetailSchema, { code }),
    resendChallenge: (challengeId) =>
      write('POST', E.resendChallenge(challengeId), billingChallengeSchema),
    getEntitlements: () => get(E.entitlements, entitlementsSchema),
    listOverrides: (query) => get(E.overrides(query), overridePageSchema),
    grantOverride: (input) => write('POST', E.grantOverride, overrideRowSchema, input),
    endOverride: (id, reason) => write('POST', E.endOverride(id), overrideRowSchema, { reason }),
    getUserBilling: (userId) => get(E.user(userId), userBillingSchema),
    getSettings: () => get(E.settings, billingSettingsSchema),
    updateSettings: (patch) => write('PATCH', E.settings, billingSettingsSchema, patch),
  };
}
