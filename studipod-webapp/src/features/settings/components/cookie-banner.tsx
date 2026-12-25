'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import { useAccountCookieSync, useSaveCookieChoices } from '../hooks/use-cookie-choices';
import type { CookieChoices } from '../lib/cookie-choices';
import { useSettingsStore } from '../lib/settings-store';
import { CookieSettingsDialog } from './dialogs/cookie-settings-dialog';

/** How long the banner takes to leave (matches `animate-leave`). */
const LEAVE_MS = 160;

const ALL: CookieChoices = { preferences: true, analytics: true };
const ESSENTIAL_ONLY: CookieChoices = { preferences: false, analytics: false };

/**
 * The cookie banner, on every page until a choice exists: this browser's (signed out) or the
 * account's (signed in, loaded from `GET /account/preferences`). Accept all, Essential only,
 * or Manage choices (the Cookie settings popup). Strictly necessary cookies are always on.
 * It also keeps this browser and the account in step (`useAccountCookieSync`).
 */
export function CookieBanner() {
  const t = useTranslations('Settings.Terms.Cookies');
  const tb = useTranslations('Settings.Terms.Cookies.Banner');
  const tc = useTranslations('Settings.Common');
  const titleId = useId();
  const { isLive, account } = useAccountCookieSync();
  const hasChoice = useSettingsStore((state) => state.hasCookieChoice);
  const save = useSaveCookieChoices();
  const isLoaded = useSettingsStore((state) => state.hasReadCookieChoices);
  const [isManaging, setIsManaging] = useState(false);
  const [isShown, setIsShown] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  // This browser's choice is read after hydration, so the server's page and the first paint match.
  useEffect(() => {
    useSettingsStore.getState().loadCookieChoices();
  }, []);

  // A signed-in candidate's banner waits for the account: it may already hold a choice.
  const isWanted = isLoaded && !hasChoice && (!isLive || (account !== null && !account.cookies));

  // Shown while wanted; once a choice is made it plays its exit, then goes.
  if (isWanted && (!isShown || isLeaving)) {
    setIsShown(true);
    setIsLeaving(false);
  }
  if (!isWanted && isShown && !isLeaving) setIsLeaving(true);

  useEffect(() => {
    if (!isLeaving) return;
    const timer = window.setTimeout(() => {
      setIsShown(false);
      setIsLeaving(false);
    }, LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [isLeaving]);

  const choose = (choices: CookieChoices) => {
    void save(choices, 'banner').then((isSaved) => {
      if (isSaved) return;
      notify.error({
        id: 'cookie-banner',
        title: t('failedTitle'),
        description: t('failedBody'),
        dismissLabel: tc('dismiss'),
      });
    });
  };

  return (
    <>
      {isShown ? (
        <section
          role="region"
          aria-labelledby={titleId}
          data-cookie-banner
          className={cn(
            'fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-[760px] flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-elevation-lg',
            'sm:inset-x-6 sm:bottom-6 md:flex-row md:items-center md:gap-5 md:p-5',
            isLeaving ? 'pointer-events-none animate-leave' : 'animate-enter',
          )}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id={titleId} className="text-body-md font-semibold text-pretty text-fg">
              {tb('title')}
            </h2>
            <p className="text-body-sm text-pretty text-fg-secondary">{tb('body')}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button variant="secondary" size="md" onClick={() => setIsManaging(true)}>
              {tb('manage')}
            </Button>
            <Button variant="secondary" size="md" onClick={() => choose(ESSENTIAL_ONLY)}>
              {tb('essentialOnly')}
            </Button>
            <Button size="md" onClick={() => choose(ALL)}>
              {tb('acceptAll')}
            </Button>
          </div>
        </section>
      ) : null}
      <CookieSettingsDialog
        open={isManaging}
        source="banner"
        onCancel={() => setIsManaging(false)}
        onSaved={() => setIsManaging(false)}
      />
    </>
  );
}
