'use client';

import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { CandidateProfile } from '../../api/contract';

const RING_SIZE = 64;
const STROKE = 6;
const RADIUS = (RING_SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** A factor at or above this score counts as a reason you match (green tick). */
const STRONG_FACTOR = 50;

/**
 * Compatibility (design "Compatibility" card): the score in a green ring that draws itself
 * in, its rating, and why you match, one ticked line per score input.
 */
export function CompatibilityPanel({ profile }: { profile: CandidateProfile }) {
  const t = useTranslations('Partners.profile');
  const offset = CIRCUMFERENCE * (1 - profile.match / 100);

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-canvas p-4 md:p-5">
      <div className="flex items-center gap-3">
        <div className="relative grid size-16 shrink-0 place-items-center">
          <svg
            aria-hidden
            width={RING_SIZE}
            height={RING_SIZE}
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            className="absolute inset-0 -rotate-90"
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
              className="stroke-success-subtle"
            />
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={offset}
              className="stroke-icon-success motion-safe:animate-[ring-draw_700ms_var(--motion-ease-out)_backwards]"
              style={{ '--ring-from': CIRCUMFERENCE } as CSSProperties}
            />
          </svg>
          <span className="sr-only">{t('compatibilityLabel', { percent: profile.match })}</span>
          <span aria-hidden className="text-body-sm font-semibold text-fg">
            {profile.match}%
          </span>
        </div>
        <div className="flex flex-col">
          <h3 className="text-h4 font-semibold text-fg">{t('compatibility')}</h3>
          <p className="text-caption font-medium text-success-fg">
            {t(`rating.${profile.rating}`)}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h4 className="text-caption font-semibold tracking-wide text-fg-secondary uppercase">
          {t('whyMatch')}
        </h4>
        <ul className="flex flex-col gap-3">
          {profile.factors.map((factor) => (
            <li key={factor.key} className="flex items-start gap-2.5">
              <ShellIcon
                name={factor.score >= STRONG_FACTOR ? 'check-circle' : 'info'}
                size={18}
                className={cn(
                  'mt-px shrink-0',
                  factor.score >= STRONG_FACTOR ? 'text-icon-success' : 'text-icon',
                )}
              />
              <div className="flex flex-col">
                <span className="text-body-sm font-medium text-fg">
                  {t(`factors.${factor.key}`)}
                </span>
                <span className="text-caption text-fg-secondary">{factor.detail}</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-caption text-fg-tertiary">{t('scoreNote')}</p>
      </div>
    </section>
  );
}
