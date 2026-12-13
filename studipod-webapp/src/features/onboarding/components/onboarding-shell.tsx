'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { ExitDraftProvider } from '../hooks/use-exit-draft';
import { useOnboardingProgress } from '../hooks/use-onboarding';
import { useAfterOnboardingPath } from '../hooks/use-return-path';
import Link from 'next/link';

import {
  ONBOARDING_ROUTES,
  STEP_COUNT,
  STEP_IDS,
  stepFromPath,
  stepNumber,
  type StepId,
} from '../lib/steps';
import { CompletionCard } from './completion-card';
import { ProgressSegments } from './progress-segments';
import { SaveExitDialog } from './save-exit-dialog';
import { StepTracker } from './step-tracker';

/**
 * Onboarding layout (design 11 · Onboarding & Profile Setup).
 * Desktop (1024px+): grey page, white card, a 360px brand sidebar with the step tracker and
 * profile completion, and the step on the right under "Step X of 8". Tablet: the sidebar
 * becomes a brand band on top of the card ("Step X of 8 · Name" and a white bar). Phones:
 * a full-width brand band, the step below, and the actions pinned to the bottom.
 *
 * The layout persists across steps, so the sidebar and bands stay put while each step
 * slides in; the tracker, bars and completion ease to their new values.
 */
export function OnboardingShell({ children }: { children: ReactNode }) {
  const t = useTranslations('Onboarding');
  const pathname = usePathname();
  const { data: progress } = useOnboardingProgress();
  const [isSaveExitOpen, setIsSaveExitOpen] = useState(false);
  const after = useAfterOnboardingPath();

  // Finding partners and All set: every step is done and the bars are full.
  const isSetupComplete =
    pathname === ONBOARDING_ROUTES.findingPartners || pathname === ONBOARDING_ROUTES.allSet;
  // On the entry page (Welcome back) the tracker shows where the candidate left off.
  const current: StepId = stepFromPath(pathname) ?? progress?.currentStep ?? STEP_IDS[0];
  const number = isSetupComplete ? STEP_COUNT : stepNumber(current);
  const stepName = t(`Steps.${current}`);
  const completed = isSetupComplete ? STEP_IDS : (progress?.completedSteps ?? []);

  const linkClass = (tone: 'light' | 'band') =>
    tone === 'light'
      ? 'shrink-0 cursor-pointer rounded-sm text-body-md font-medium whitespace-nowrap text-link transition-colors hover:text-action-hover hover:underline focus-visible:shadow-focus focus-visible:outline-none'
      : 'shrink-0 cursor-pointer rounded-sm text-body-md font-medium whitespace-nowrap text-on-sidebar transition-colors hover:text-on-brand focus-visible:shadow-focus focus-visible:outline-none';

  const saveExit = (tone: 'light' | 'band') =>
    isSetupComplete ? (
      <Link href={after.href} onClick={after.onLeave} className={linkClass(tone)}>
        {/* Going back to the page they wanted rather than the dashboard: just "Skip". */}
        {after.isReturning ? (
          t('Shell.skip')
        ) : tone === 'band' ? (
          <>
            <span className="md:hidden">{t('Shell.skip')}</span>
            <span className="hidden md:inline">{t('Shell.skipToDashboard')}</span>
          </>
        ) : (
          t('Shell.skipToDashboard')
        )}
      </Link>
    ) : (
      <button type="button" onClick={() => setIsSaveExitOpen(true)} className={linkClass(tone)}>
        {t('Shell.saveExit')}
      </button>
    );

  return (
    <ExitDraftProvider>
      <div
        data-onboarding
        className="flex min-h-dvh flex-col bg-surface pb-[env(safe-area-inset-bottom)] md:bg-subtle md:p-8 lg:h-dvh lg:min-h-[640px] phone-landscape:bg-surface phone-landscape:p-0"
      >
        <div className="flex flex-1 flex-col md:rounded-2xl md:bg-surface md:p-4 md:shadow-elevation-sm lg:min-h-0 lg:flex-row phone-landscape:rounded-none phone-landscape:p-0 phone-landscape:shadow-none">
          {/* Phones and tablet: brand band. */}
          <header className="flex flex-col gap-3 px-5 py-4 bg-brand-glow md:gap-[14px] md:rounded-xl md:px-8 md:py-6 lg:hidden phone-landscape:rounded-none phone-landscape:py-4">
            <div className="flex items-center justify-between gap-3">
              <Image
                src="/images/studipod-logo-reverse.png"
                alt={t('Shell.logoAlt')}
                width={120}
                height={21}
                preload
                unoptimized
                className="h-auto w-24 md:w-[120px]"
              />
              {saveExit('band')}
            </div>
            <p className="text-caption font-medium text-on-sidebar md:text-body-md md:leading-4">
              {isSetupComplete
                ? t('Shell.setupComplete')
                : t('Shell.stepOfNamed', { number, total: STEP_COUNT, step: stepName })}
            </p>
            <ProgressSegments
              current={number}
              tone="band"
              className="h-1 flex-none *:rounded-[2px] md:h-1.5 md:*:rounded-[3px]"
            />
          </header>

          {/* Desktop: sidebar with the tracker. */}
          <aside className="hidden w-[360px] shrink-0 flex-col justify-between gap-8 overflow-y-auto rounded-xl p-8 bg-brand-glow lg:flex">
            <div className="flex flex-col gap-10">
              <Image
                src="/images/studipod-logo-reverse.png"
                alt={t('Shell.logoAlt')}
                width={120}
                height={21}
                preload
                unoptimized
                className="h-auto w-[120px]"
              />
              <StepTracker
                current={isSetupComplete ? null : current}
                completed={completed}
                summaries={progress?.summaries ?? {}}
              />
            </div>
            <CompletionCard
              percent={progress?.completion ?? 0}
              isFinished={isSetupComplete || progress?.isFinished}
            />
          </aside>

          <main className="flex min-w-0 flex-1 flex-col gap-6 px-5 pt-6 pb-[105px] md:px-12 md:py-8 lg:min-h-0 phone-landscape:py-6">
            <div className="hidden h-5 items-center gap-4 lg:flex">
              <p className="text-body-md font-medium whitespace-nowrap text-fg-secondary">
                {isSetupComplete
                  ? t('Shell.setupComplete')
                  : t('Shell.stepOf', { number, total: STEP_COUNT })}
              </p>
              <ProgressSegments current={number} tone="light" className="h-1 *:rounded-[2px]" />
              {saveExit('light')}
            </div>
            {children}
          </main>
        </div>

        <SaveExitDialog open={isSaveExitOpen} onClose={() => setIsSaveExitOpen(false)} />
      </div>
    </ExitDraftProvider>
  );
}
