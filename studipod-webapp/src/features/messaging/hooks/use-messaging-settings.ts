'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { partnersKeys } from '@/features/matching/hooks/use-partners';

import type { MessagePolicy, MessagingSettings } from '../api';
import { messagesApi, messagesKeys } from './use-messages';

const settingsKey = [...messagesKeys.all, 'settings'] as const;

export type MessagingSettingsState = {
  /** The saved online status setting; null until it has loaded. */
  showOnline: boolean | null;
  /** Read receipts ("Seen"); null until it has loaded. */
  readReceipts: boolean | null;
  /** Who can send you a message request; null until it has loaded. */
  whoCanMessage: MessagePolicy | null;
  /** Saves a change; resolves false when it couldn't be saved (the control goes back). */
  save: (change: Partial<MessagingSettings>) => Promise<boolean>;
};

/**
 * Settings › Privacy & visibility, kept by the Messages API: "When you're online or last
 * seen" (off hides yours from everyone and theirs from you), "Read receipts" (the same,
 * for "Seen") and "Who can message you".
 * Messages reloads its list after a change, since what it may show has changed, and so does
 * Find partners after an online status change (its dots and Online sort follow it).
 */
export function useMessagingSettings(): MessagingSettingsState {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: settingsKey,
    queryFn: async () => (await messagesApi()).presenceSettings(),
    retry: 1,
  });
  const mutation = useMutation({
    mutationFn: async (change: Partial<MessagingSettings>) =>
      (await messagesApi()).setPresenceSettings(change),
    onMutate: (change) => {
      const previous = queryClient.getQueryData<MessagingSettings>(settingsKey);
      if (previous) queryClient.setQueryData(settingsKey, { ...previous, ...change });
      return { previous };
    },
    onError: (_error, _change, context) => {
      queryClient.setQueryData(settingsKey, context?.previous);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsKey, saved);
    },
    onSettled: (_saved, _error, change) => {
      void queryClient.invalidateQueries({ queryKey: messagesKeys.conversations });
      // Read receipts change "Seen" on what you send too.
      if (change.readReceipts !== undefined) {
        void queryClient.invalidateQueries({ queryKey: messagesKeys.threads });
      }
      // Find partners shows online dots (and sorts by them) under the same rule.
      if (change.showOnline !== undefined) {
        void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
      }
    },
  });

  return {
    showOnline: query.data?.showOnline ?? null,
    readReceipts: query.data?.readReceipts ?? null,
    whoCanMessage: query.data?.whoCanMessage ?? null,
    save: async (change) => {
      try {
        await mutation.mutateAsync(change);
        return true;
      } catch {
        return false;
      }
    },
  };
}
