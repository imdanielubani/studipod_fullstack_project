'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { notificationsApi, notificationsKeys } from './use-notifications';
import {
  browserPushState,
  turnOffPush,
  turnOnPush,
  type BrowserPushState,
  type TurnOnResult,
} from '../lib/web-push';

/**
 * Push in this browser: its state (null while checking), Turn on (asks for permission, then
 * subscribes with the API's public key), Turn off, and a fresh check after the person allowed
 * notifications in the browser's own settings. The state is shared through the query cache,
 * so Settings › Notifications, the bell's page and the push banner always agree, and it is
 * read again when the window regains focus (the person may have changed the site settings).
 */
export function useBrowserPush() {
  const queryClient = useQueryClient();
  const [isBusy, setIsBusy] = useState(false);
  const query = useQuery({
    queryKey: notificationsKeys.browserPush,
    queryFn: browserPushState,
    retry: false,
  });

  const recheck = useCallback(async (): Promise<BrowserPushState> => {
    const next = await browserPushState();
    queryClient.setQueryData(notificationsKeys.browserPush, next);
    return next;
  }, [queryClient]);

  const turnOn = async (publicKey: string): Promise<TurnOnResult> => {
    setIsBusy(true);
    try {
      const result = await turnOnPush(await notificationsApi(), publicKey);
      await recheck();
      return result;
    } finally {
      setIsBusy(false);
    }
  };

  const turnOff = async (): Promise<boolean> => {
    setIsBusy(true);
    try {
      await turnOffPush(await notificationsApi());
      return true;
    } catch {
      return false;
    } finally {
      await recheck();
      setIsBusy(false);
    }
  };

  return { state: query.data ?? null, isBusy, turnOn, turnOff, recheck };
}
