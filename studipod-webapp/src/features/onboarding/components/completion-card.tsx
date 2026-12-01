'use client';

import { useTranslations } from 'next-intl';

/**
 * "Profile completion" card at the foot of the desktop sidebar: the percentage and a 6px
 * rose bar that grows (scaleX, 600ms ease-out) as answers are saved.
 */
export function CompletionCard({
  percent,
  isFinished = false,
}: {
  percent: number;
  /** After setup: the helper suggests a photo, or confirms the profile is complete. */
  isFinished?: boolean;
}) {
  const t = useTranslations('Onboarding.Shell');
  const value = Math.min(100, Math.max(0, Math.round(percent)));

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-white/18 bg-white/8 p-4">
      <div className="flex items-center justify-between gap-3 text-body-md font-medium whitespace-nowrap text-on-brand">
        <span id="profile-completion-label">{t('completion')}</span>
        <span className="tabular-nums">{t('completionValue', { percent: value })}</span>
      </div>
      <div
        role="progressbar"
        aria-labelledby="profile-completion-label"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="h-1.5 overflow-hidden rounded-full bg-white/18"
      >
        <div
          className="h-full origin-left rounded-[3px] bg-brand-accent transition-transform duration-600 ease-out"
          style={{ transform: `scaleX(${value / 100})` }}
        />
      </div>
      <p className="text-caption text-on-sidebar">
        {value >= 100
          ? t('completionHelpDone')
          : isFinished
            ? t('completionHelpPhoto')
            : t('completionHelp')}
      </p>
    </div>
  );
}
