'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Fragment } from 'react';

import { PageTransition } from '@/components/motion/page-transition';

import type { LaunchPhase } from '../hooks/use-launch-status';

type SplashViewProps = {
  phase: LaunchPhase;
  year: number;
  onRetry?: () => void;
  /** Called once the logo is on screen (or failed to load), so the splash is never skipped. */
  onLogoShown?: () => void;
};

const noop = (): void => undefined;

/**
 * Splash screen (design 09 · Splash Screen): brand-dark canvas, the reverse logo and the
 * tagline stay fixed while only the status area below them changes.
 *
 * The logo is a small static file (2x its display size), preloaded from the page head and
 * precached by the service worker, so it appears with the first paint. It bypasses the
 * image optimiser, which would resize it on the first request and delay it.
 *
 * Motion (every app open): the logo grows in from 96%, the tagline rises in after it, then
 * the status area fades in; each status change animates in afresh. The page fades out when
 * the app moves on.
 */
export function SplashView({ phase, year, onRetry = noop, onLogoShown = noop }: SplashViewProps) {
  const t = useTranslations('Splash');

  return (
    <PageTransition>
      <div className="fixed inset-0 flex flex-col items-center overflow-y-auto px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-on-brand bg-brand-glow md:px-20 md:pt-8 md:pb-8">
        {/*
        The logo, tagline and progress bar are centred on screen. The status slot keeps the
        progress bar's height, and longer status content (slow, offline) hangs below it, so
        the logo never moves between states. Short screens fall back to normal flow.
      */}
        <main className="flex w-full flex-1 flex-col items-center justify-center gap-[22px] text-center md:gap-7">
          <h1 className="m-0">
            <Image
              src="/images/studipod-logo-reverse.png"
              alt={t('logoAlt')}
              width={240}
              height={43}
              preload
              unoptimized
              onLoad={onLogoShown}
              onError={onLogoShown}
              className="h-auto w-[180px] animate-pop md:w-[240px]"
            />
          </h1>
          <p className="animate-enter text-sm leading-5 text-on-brand/85 [animation-delay:120ms] md:text-base md:leading-6">
            {t('tagline')}
          </p>
          <div
            role="status"
            aria-live="polite"
            className="flex h-5 w-[min(380px,100%)] animate-fade-in flex-col items-center gap-3 overflow-visible pt-4 [animation-delay:240ms] *:shrink-0 *:animate-enter md:h-7 md:pt-6 [@media(max-height:640px)]:h-auto"
          >
            {/* Keyed so each status change (loading → slow → offline) animates in afresh. */}
            <Fragment key={phase}>
              <SplashStatus phase={phase} onRetry={onRetry} />
            </Fragment>
          </div>
        </main>
        <footer className="absolute inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-xs leading-4 text-on-brand/60 md:bottom-8 [@media(max-height:640px)]:static [@media(max-height:640px)]:pt-10">
          {t('footer', { year })}
        </footer>
      </div>
    </PageTransition>
  );
}

function SplashStatus({ phase, onRetry }: { phase: LaunchPhase; onRetry: () => void }) {
  const t = useTranslations('Splash');

  if (phase === 'offline') {
    return (
      <>
        <span className="flex size-14 items-center justify-center rounded-full bg-on-brand/14">
          <Image src="/icons/ui/wifi-off.svg" alt="" width={26} height={26} unoptimized />
        </span>
        <h2 className="text-xl leading-7 font-semibold tracking-[-0.1px]">{t('offlineTitle')}</h2>
        <p className="max-w-[300px] text-[13px] leading-[18px] text-on-brand/80 md:max-w-[380px]">
          {t('offlineDescription')}
        </p>
        <RetryButton label={t('tryAgain')} onRetry={onRetry} />
      </>
    );
  }

  if (phase === 'slow') {
    return (
      <>
        <Image
          src="/icons/ui/spinner.svg"
          alt=""
          width={24}
          height={24}
          unoptimized
          className="animate-spin motion-reduce:animate-none"
        />
        <h2 className="text-base leading-6 font-semibold">{t('slowTitle')}</h2>
        <p className="max-w-[300px] text-[13px] leading-[18px] text-on-brand/80 md:max-w-[360px]">
          {t('slowDescription')}
        </p>
        <RetryButton label={t('tryAgain')} onRetry={onRetry} />
      </>
    );
  }

  return (
    <>
      <div
        role="progressbar"
        aria-label={t('progressLabel')}
        className="relative h-1 w-[180px] overflow-hidden rounded-[2px] bg-on-brand/20 md:w-[220px]"
      >
        <div className="absolute inset-y-0 left-0 w-2/5 animate-indeterminate rounded-[2px] bg-on-brand motion-reduce:w-3/5 motion-reduce:animate-none" />
      </div>
      {phase === 'loading' ? (
        <p className="text-[13px] leading-[18px] text-on-brand/75">{t('loading')}</p>
      ) : null}
    </>
  );
}

function RetryButton({ label, onRetry }: { label: string; onRetry: () => void }) {
  return (
    <button
      type="button"
      onClick={onRetry}
      className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-surface px-5 text-sm leading-5 font-medium text-action-primary transition-[background-color,transform] hover:bg-[var(--color-bg-brand-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-brand active:scale-[0.98]"
    >
      <Image src="/icons/ui/refresh.svg" alt="" width={18} height={18} unoptimized />
      {label}
    </button>
  );
}
