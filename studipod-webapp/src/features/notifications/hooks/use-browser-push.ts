'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { ApiError } from '@/lib/api/api-error';

import { notificationsApi, notificationsKeys } from './use-notifications';
import {
  browserPushState,
  NoPushSubscriptionError,
  resyncPush,
  sendTestPush,
  turnOffPush,
  turnOnPush,
  type BrowserPushState,
  type TurnOnResult,
} from '../lib/web-push';

/** What "Send a test notification" did: sent, this browser has no subscription, or failed. */
export type TestPushResult = 'sent' | 'noDevice' | 'failed';

/** The API code for "this browser has no subscription" (404). */
export const PUSH_NO_DEVICE_CODE = 'notifications.push_no_device';

/**
 * Push in this browser: its state (null while checking), Turn on (asks for permission, then
 * subscribes with the API's public key), Turn off, Send a test notification, and a fresh check
 * after the person allowed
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

  const [isTesting, setIsTesting] = useState(false);
  const sendTest = async (): Promise<TestPushResult> => {
    setIsTesting(true);
    try {
      const api = await notificationsApi();
      try {
        await sendTestPush(api);
      } catch (error: unknown) {
        // The API forgot this browser (for example after a sign-out elsewhere): send it again.
        const isForgotten = error instanceof ApiError && error.code === PUSH_NO_DEVICE_CODE;
        if (!isForgotten || !(await resyncPush(api))) throw error;
        await sendTestPush(api);
      }
      return 'sent';
    } catch (error: unknown) {
      const isNoDevice =
        error instanceof NoPushSubscriptionError ||
        (error instanceof ApiError && error.code === PUSH_NO_DEVICE_CODE);
      if (!isNoDevice) return 'failed';
      await recheck();
      return 'noDevice';
    } finally {
      setIsTesting(false);
    }
  };

  return { state: query.data ?? null, isBusy, isTesting, turnOn, turnOff, sendTest, recheck };
}
