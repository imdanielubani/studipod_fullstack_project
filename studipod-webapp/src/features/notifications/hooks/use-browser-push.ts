'use client';

import { useCallback, useEffect, useState } from 'react';

import { notificationsApi } from './use-notifications';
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
 * notifications in the browser's own settings.
 */
export function useBrowserPush() {
  const [state, setState] = useState<BrowserPushState | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const recheck = useCallback(async (): Promise<BrowserPushState> => {
    const next = await browserPushState();
    setState(next);
    return next;
  }, []);

  useEffect(() => {
    let isCurrent = true;
    void browserPushState().then((next) => {
      if (isCurrent) setState(next);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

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

  return { state, isBusy, turnOn, turnOff, recheck };
}
