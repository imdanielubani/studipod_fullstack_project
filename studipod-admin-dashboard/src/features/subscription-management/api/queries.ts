'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { usersKeys } from '@/features/user-management/api/queries';

import type {
  AdminPlan,
  BillingApi,
  BillingSettingsPatch,
  GrantOverrideInput,
  NewPlanInput,
  OverrideListQuery,
  PaymentDetail,
  PlanInput,
  RefundInput,
  SubscriptionListQuery,
  TransactionListQuery,
} from './contract';
import { loadBillingApi } from './index';

/** Query keys for the Billing screens. */
export const billingKeys = {
  all: ['billing'] as const,
  overview: () => [...billingKeys.all, 'overview'] as const,
  plans: () => [...billingKeys.all, 'plans'] as const,
  plan: (id: string) => [...billingKeys.all, 'plan', id] as const,
  subscriptionLists: () => [...billingKeys.all, 'subscriptions'] as const,
  subscriptions: (query: SubscriptionListQuery) =>
    [...billingKeys.subscriptionLists(), query] as const,
  subscription: (id: string) => [...billingKeys.all, 'subscription', id] as const,
  transactionLists: () => [...billingKeys.all, 'transactions'] as const,
  transactions: (query: TransactionListQuery) =>
    [...billingKeys.transactionLists(), query] as const,
  payment: (id: string) => [...billingKeys.all, 'payment', id] as const,
  entitlements: () => [...billingKeys.all, 'entitlements'] as const,
  overrideLists: () => [...billingKeys.all, 'overrides'] as const,
  overrides: (query: OverrideListQuery) => [...billingKeys.overrideLists(), query] as const,
  user: (userId: string) => [...billingKeys.all, 'user', userId] as const,
  settings: () => [...billingKeys.all, 'settings'] as const,
};

const api = loadBillingApi;

export const useBillingOverview = (enabled = true) =>
  useQuery({
    queryKey: billingKeys.overview(),
    queryFn: async () => (await api()).getOverview(),
    enabled,
  });

export const usePlans = (enabled = true) =>
  useQuery({
    queryKey: billingKeys.plans(),
    queryFn: async () => (await api()).listPlans(),
    enabled,
  });

export const usePlan = (id: string, enabled = true) =>
  useQuery({
    queryKey: billingKeys.plan(id),
    queryFn: async () => (await api()).getPlan(id),
    enabled,
  });

export const useSubscriptions = (query: SubscriptionListQuery, enabled = true) =>
  useQuery({
    queryKey: billingKeys.subscriptions(query),
    queryFn: async () => (await api()).listSubscriptions(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useSubscription = (id: string, enabled = true) =>
  useQuery({
    queryKey: billingKeys.subscription(id),
    queryFn: async () => (await api()).getSubscription(id),
    enabled,
  });

export const useTransactions = (query: TransactionListQuery, enabled = true) =>
  useQuery({
    queryKey: billingKeys.transactions(query),
    queryFn: async () => (await api()).listTransactions(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const usePayment = (id: string, enabled = true) =>
  useQuery({
    queryKey: billingKeys.payment(id),
    queryFn: async () => (await api()).getPayment(id),
    enabled,
  });

export const useEntitlements = (enabled = true) =>
  useQuery({
    queryKey: billingKeys.entitlements(),
    queryFn: async () => (await api()).getEntitlements(),
    enabled,
  });

export const useOverrides = (query: OverrideListQuery, enabled = true) =>
  useQuery({
    queryKey: billingKeys.overrides(query),
    queryFn: async () => (await api()).listOverrides(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useUserBilling = (userId: string, enabled = true) =>
  useQuery({
    queryKey: billingKeys.user(userId),
    queryFn: async () => (await api()).getUserBilling(userId),
    enabled,
  });

export const useBillingSettings = (enabled = true) =>
  useQuery({
    queryKey: billingKeys.settings(),
    queryFn: async () => (await api()).getSettings(),
    enabled,
  });

/** Billing changes can move any figure, so every billing view reloads. */
function useRefreshBilling() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: billingKeys.all });
}

export type PlanSave =
  | { kind: 'create'; input: NewPlanInput }
  | {
      kind: 'update';
      id: string;
      input: Partial<PlanInput>;
    };

function savePlan(billing: BillingApi, save: PlanSave): Promise<AdminPlan> {
  return save.kind === 'create'
    ? billing.createPlan(save.input)
    : billing.updatePlan(save.id, save.input);
}

/** Creates or edits a plan (publish and hide too). The Matching limit may follow the Free plan. */
export function useSavePlan() {
  const queryClient = useQueryClient();
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async (save: PlanSave) => savePlan(await api(), save),
    onSuccess: (plan) => {
      queryClient.setQueryData(billingKeys.plan(plan.id), plan);
      void refresh();
      void queryClient.invalidateQueries({ queryKey: ['matching'] });
    },
  });
}

export function useReorderPlans() {
  const queryClient = useQueryClient();
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async (planIds: string[]) => (await api()).reorderPlans(planIds),
    onSuccess: (list) => {
      queryClient.setQueryData(billingKeys.plans(), list);
      void refresh();
    },
  });
}

export type SubscriptionChange = { action: 'cancel' | 'resume'; id: string; reason: string };

export function useChangeSubscription() {
  const queryClient = useQueryClient();
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async ({ action, id, reason }: SubscriptionChange) => {
      const billing = await api();
      return action === 'cancel'
        ? billing.cancelSubscription(id, reason)
        : billing.resumeSubscription(id, reason);
    },
    onSuccess: (detail) => {
      queryClient.setQueryData(billingKeys.subscription(detail.id), detail);
      void refresh();
    },
  });
}

/** Step 1 of a refund: emails the administrator a code. Nothing is refunded yet. */
export const useStartRefund = () =>
  useMutation({
    mutationFn: async ({ paymentId, ...input }: RefundInput & { paymentId: string }) =>
      (await api()).startRefund(paymentId, input),
  });

export const useResendBillingCode = () =>
  useMutation({
    mutationFn: async (challengeId: string) => (await api()).resendChallenge(challengeId),
  });

/** Step 2: the code makes the refund; the payment comes back as it is now. */
export function useConfirmRefund() {
  const queryClient = useQueryClient();
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: async ({ challengeId, code }: { challengeId: string; code: string }) =>
      (await api()).confirmChallenge(challengeId, code),
    onSuccess: (payment: PaymentDetail) => {
      queryClient.setQueryData(billingKeys.payment(payment.id), payment);
      void refresh();
    },
  });
}

/** Complimentary plans change what someone can do, so their profile reloads too. */
function useRefreshPeople() {
  const queryClient = useQueryClient();
  const refresh = useRefreshBilling();
  return () => {
    void refresh();
    void queryClient.invalidateQueries({ queryKey: usersKeys.all });
  };
}

export function useGrantOverride() {
  const refresh = useRefreshPeople();
  return useMutation({
    mutationFn: async (input: GrantOverrideInput) => (await api()).grantOverride(input),
    onSuccess: refresh,
  });
}

export function useEndOverride() {
  const refresh = useRefreshPeople();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      (await api()).endOverride(id, reason),
    onSuccess: refresh,
  });
}

export function useSaveBillingSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: BillingSettingsPatch) => (await api()).updateSettings(patch),
    onSuccess: (view) => {
      queryClient.setQueryData(billingKeys.settings(), view);
      void queryClient.invalidateQueries({ queryKey: billingKeys.overview() });
    },
  });
}
