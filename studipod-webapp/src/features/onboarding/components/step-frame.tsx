'use client';

import { useTranslations } from 'next-intl';
import type { FormEvent, ReactNode } from 'react';

import { TransitionAnchor } from '@/components/motion/page-transition';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utilities/cn';

import { TextAction } from '@/features/authentication/components/auth-parts';

type StepFrameProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Badge or other content above the title (Welcome back). */
  children: ReactNode;
  /** Primary button label: "Continue", "Let’s get started", … */
  primaryLabel: ReactNode;
  /** Runs when the primary button is pressed (or Enter in a field submits the step). */
  onPrimary: () => void;
  isSaving?: boolean;
  /** The last save failed: shows the alert and turns the primary button into "Try again". */
  hasSaveError?: boolean;
  primaryDisabled?: boolean;
  onBack?: () => void;
  backLabel?: ReactNode;
  onSkip?: () => void;
  /** Defaults to "Skip"; Exam days uses "Skip for now". */
  skipLabel?: ReactNode;
};

/**
 * One onboarding step inside the shell: title and subtitle, the step's content, then the
 * actions. Tablet and desktop: a divider, Back on the left, Skip and the primary button on
 * the right, at the foot of the card. Phones: Back and a full-width primary button pinned
 * to the bottom of the screen, with Skip as a centred link at the end of the content.
 *
 * Motion: the content rises in part by part (40ms apart) when the step opens; the action
 * bar stays still while the steps slide past it.
 */
export function StepFrame({
  title,
  subtitle,
  children,
  primaryLabel,
  onPrimary,
  isSaving = false,
  hasSaveError = false,
  primaryDisabled = false,
  onBack,
  backLabel,
  onSkip,
  skipLabel,
}: StepFrameProps) {
  const t = useTranslations('Onboarding.Common');
  const showSkip = Boolean(onSkip) && !isSaving;

  return (
    <form
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!isSaving) onPrimary();
      }}
      aria-busy={isSaving || undefined}
      className="flex min-h-0 flex-1 flex-col gap-6"
    >
      <div className="-mx-1 flex min-h-0 flex-1 flex-col px-1 lg:overflow-y-auto lg:pb-1">
        <div className="flex enter-stagger flex-col items-stretch gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-h2 font-semibold text-fg md:text-h1 md:font-bold">{title}</h1>
            {subtitle ? (
              <p className="text-body-md text-fg-secondary md:text-body-lg">{subtitle}</p>
            ) : null}
          </div>
          {hasSaveError ? (
            <Alert tone="danger" title={t('saveErrorTitle')}>
              {t('saveErrorBody')}
            </Alert>
          ) : null}
          {children}
          {showSkip ? (
            <div className="flex justify-center md:hidden">
              <TextAction onClick={() => onSkip?.()} className="text-body-md">
                {skipLabel ?? t('skip')}
              </TextAction>
            </div>
          ) : null}
        </div>
      </div>

      <span aria-hidden className="hidden h-px w-full shrink-0 bg-line md:block" />

      <TransitionAnchor name="onboarding-actions">
        <div
          className={cn(
            'fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-surface px-5 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]',
            'md:static md:z-auto md:border-0 md:bg-transparent md:p-0',
          )}
        >
          {onBack ? (
            <Button variant="secondary" onClick={onBack} disabled={isSaving}>
              {backLabel ?? t('back')}
            </Button>
          ) : null}
          <div className="flex flex-1 items-center justify-end gap-6">
            {showSkip ? (
              <TextAction onClick={() => onSkip?.()} className="hidden text-body-md md:inline-flex">
                {skipLabel ?? t('skip')}
              </TextAction>
            ) : null}
            <Button
              type="submit"
              isLoading={isSaving}
              loadingLabel={t('saving')}
              disabled={primaryDisabled}
              className="flex-1 md:flex-none"
            >
              {hasSaveError ? t('tryAgain') : primaryLabel}
            </Button>
          </div>
        </div>
      </TransitionAnchor>
    </form>
  );
}
