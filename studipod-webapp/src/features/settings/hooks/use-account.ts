'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { SsoProvider } from '@/features/authentication/api/contract';
import { loadNotificationsApi } from '@/features/notifications/api';
import { resyncPush } from '@/features/notifications/lib/web-push';
import { useSessionStore } from '@/stores/session-store';

import {
  loadAccountApi,
  type Account,
  type AccountChange,
  type DataExport,
  type PendingEmail,
  type TwoStepStatus,
  type TwoStepTurnOff,
} from '../api/account';
import { useSettingsStore } from '../lib/settings-store';

export const accountKeys = {
  all: ['settings', 'account'] as const,
  details: ['settings', 'account', 'details'] as const,
  devices: ['settings', 'account', 'devices'] as const,
  signInMethods: ['settings', 'account', 'sign-in-methods'] as const,
  dataExport: ['settings', 'account', 'data-export'] as const,
  twoStep: ['settings', 'account', 'two-step'] as const,
};

/** While a file is being prepared, Settings checks again this often. */
const EXPORT_POLL_MS = 10_000;

/**
 * Logging out other devices also removes push subscriptions saved before the API linked them
 * to a sign-in, so this browser sends its own again (push keeps working here).
 */
function keepThisBrowserPush(): void {
  void (async () => {
    try {
      await resyncPush(await loadNotificationsApi());
    } catch {
      // The next app start sends it again.
    }
  })();
}

/** The rest of the app (the shell, the menu's profile card) shows the saved name and email. */
function share(account: Account): void {
  useSessionStore.getState().updateCandidate(account.candidate);
  useSettingsStore.getState().update('personal', {
    firstName: account.firstName,
    lastName: account.lastName,
    email: account.email,
  });
}

export function useAccount() {
  return useQuery({
    queryKey: accountKeys.details,
    queryFn: async () => (await loadAccountApi()).getAccount(),
    retry: 1,
  });
}

export function useUpdateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: AccountChange) => (await loadAccountApi()).updateAccount(change),
    onSuccess: (account) => {
      queryClient.setQueryData(accountKeys.details, account);
      share(account);
    },
  });
}

/** Keeps the waiting email on the cached account. */
function setPending(
  queryClient: ReturnType<typeof useQueryClient>,
  pendingEmail: PendingEmail | null,
) {
  queryClient.setQueryData<Account>(accountKeys.details, (current) =>
    current ? { ...current, pendingEmail } : current,
  );
}

export function useRequestEmailChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { newEmail: string; password?: string }) =>
      (await loadAccountApi()).requestEmailChange(input),
    onSuccess: (pending) => setPending(queryClient, pending),
  });
}

export function useResendEmailChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await loadAccountApi()).resendEmailChange(),
    onSuccess: (pending) => setPending(queryClient, pending),
  });
}

export function useCancelEmailChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await loadAccountApi()).cancelEmailChange(),
    onSuccess: () => setPending(queryClient, null),
    onError: () => void queryClient.invalidateQueries({ queryKey: accountKeys.details }),
  });
}

export function useSendSetPasswordLink() {
  return useMutation({
    mutationFn: async (email: string) => (await loadAccountApi()).sendSetPasswordLink(email),
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }) =>
      (await loadAccountApi()).changePassword(input),
    onSuccess: ({ passwordChangedAt }) => {
      queryClient.setQueryData<Account>(accountKeys.details, (current) =>
        current ? { ...current, passwordChangedAt } : current,
      );
      void queryClient.invalidateQueries({ queryKey: accountKeys.devices });
      keepThisBrowserPush();
    },
  });
}

export function useDevices() {
  return useQuery({
    queryKey: accountKeys.devices,
    queryFn: async () => (await loadAccountApi()).listDevices(),
    retry: 1,
  });
}

export function useLogOutDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string) => (await loadAccountApi()).logOutDevice(sessionId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: accountKeys.devices }),
  });
}

export function useLogOutOtherDevices() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await loadAccountApi()).logOutOtherDevices(),
    onSuccess: keepThisBrowserPush,
    onSettled: () => queryClient.invalidateQueries({ queryKey: accountKeys.devices }),
  });
}

export function useSignInMethods() {
  return useQuery({
    queryKey: accountKeys.signInMethods,
    queryFn: async () => (await loadAccountApi()).signInMethods(),
    retry: 1,
  });
}

export function useConnectProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ provider, signal }: { provider: SsoProvider; signal: AbortSignal }) =>
      (await loadAccountApi()).connect(provider, signal),
    onSuccess: (methods) => queryClient.setQueryData(accountKeys.signInMethods, methods),
  });
}

export function useDisconnectProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (identityId: string) => (await loadAccountApi()).disconnect(identityId),
    onSuccess: (methods) => queryClient.setQueryData(accountKeys.signInMethods, methods),
  });
}

export function useDataExport() {
  return useQuery({
    queryKey: accountKeys.dataExport,
    queryFn: async () => (await loadAccountApi()).dataExport(),
    retry: 1,
    // A file being prepared is checked again until it is ready.
    refetchInterval: (query) =>
      (query.state.data as DataExport | undefined)?.status === 'preparing' ? EXPORT_POLL_MS : false,
  });
}

export function useRequestDataExport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await loadAccountApi()).requestDataExport(),
    onSuccess: (state) => queryClient.setQueryData(accountKeys.dataExport, state),
  });
}

/** Two-step verification status: Password & security and the Settings home badge. */
export function useTwoStep() {
  return useQuery({
    queryKey: accountKeys.twoStep,
    queryFn: async () => (await loadAccountApi()).twoStepStatus(),
    retry: 1,
  });
}

export function useStartTwoStepSetup() {
  return useMutation({
    mutationFn: async () => (await loadAccountApi()).startTwoStepSetup(),
  });
}

export function useConfirmTwoStepSetup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => (await loadAccountApi()).confirmTwoStepSetup(code),
    onSuccess: ({ enabledAt, recoveryCodes }) =>
      queryClient.setQueryData<TwoStepStatus>(accountKeys.twoStep, {
        enabled: true,
        enabledAt,
        recoveryCodesLeft: recoveryCodes.length,
      }),
  });
}

export function useRegenerateRecoveryCodes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (proof: { code?: string; password?: string }) =>
      (await loadAccountApi()).regenerateRecoveryCodes(proof),
    onSuccess: ({ recoveryCodes }) =>
      queryClient.setQueryData<TwoStepStatus>(accountKeys.twoStep, (current) =>
        current ? { ...current, recoveryCodesLeft: recoveryCodes.length } : current,
      ),
  });
}

export function useTurnOffTwoStep() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (proof: TwoStepTurnOff) => (await loadAccountApi()).turnOffTwoStep(proof),
    onSuccess: (status) => queryClient.setQueryData(accountKeys.twoStep, status),
    // A refusal may mean it was already off: read the status again.
    onError: () => void queryClient.invalidateQueries({ queryKey: accountKeys.twoStep }),
  });
}
