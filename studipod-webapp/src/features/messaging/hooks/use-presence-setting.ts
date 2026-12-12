'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { messagesSource } from '../api';
import { messagesApi, messagesKeys } from './use-messages';

const presenceKey = [...messagesKeys.all, 'presence'] as const;
/** With the built-in sample the setting stays on this device. */
const IS_SAMPLE = messagesSource() === 'sample';

export type PresenceSetting = {
  /** The saved setting; null until it has loaded (or with the sample). */
  showOnline: boolean | null;
  /** Saves it; resolves false when it couldn't be saved (the switch goes back). */
  save: (showOnline: boolean) => Promise<boolean>;
};

/**
 * Settings › Privacy & visibility › "When you're online or last seen", kept by the Messages
 * API: off hides yours from everyone and theirs from you. Messages reloads its list after a
 * change, since what it may show has changed.
 */
export function usePresenceSetting(): PresenceSetting {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: presenceKey,
    queryFn: async () => (await messagesApi()).presenceSettings(),
    enabled: !IS_SAMPLE,
    retry: 1,
  });
  const mutation = useMutation({
    mutationFn: async (showOnline: boolean) =>
      (await messagesApi()).setPresenceSettings(showOnline),
    onMutate: (showOnline) => {
      const previous = queryClient.getQueryData<{ showOnline: boolean }>(presenceKey);
      queryClient.setQueryData(presenceKey, { showOnline });
      return { previous };
    },
    onError: (_error, _showOnline, context) => {
      queryClient.setQueryData(presenceKey, context?.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: messagesKeys.conversations });
    },
  });

  return {
    showOnline: IS_SAMPLE ? null : (query.data?.showOnline ?? null),
    save: async (showOnline) => {
      if (IS_SAMPLE) return true;
      try {
        await mutation.mutateAsync(showOnline);
        return true;
      } catch {
        return false;
      }
    },
  };
}
