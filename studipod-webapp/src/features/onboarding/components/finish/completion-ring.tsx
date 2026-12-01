'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utilities/cn';

const SIZE = 112;
const RADIUS = 52.08;
/** 7% of the diameter. */
const STROKE = 7.84;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** Matches the arc's stroke-dashoffset transition. */
const FILL_MS = 800;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Counts the centre number from its previous value to `target` on the same ease-out as the
 * arc. Under reduced motion it jumps straight to the value.
 */
function useCountUp(target: number): number {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let frame = 0;
    const from = shown;
    const start = performance.now();
    const step = (now: number) => {
      if (prefersReducedMotion()) {
        setShown(target);
        return;
      }
      const progress = Math.min(1, (now - start) / FILL_MS);
      const eased = 1 - (1 - progress) ** 3;
      setShown(Math.round(from + (target - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // Only a new target starts a new count; `shown` is where it starts from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return shown;
}

/**
 * Profile completion ring (design 10 · All set): a 112px ring with a subtle track and a
 * brand arc from 12 o'clock, clockwise; green and full at 100%. The arc fills from empty on
 * arrival and eases from 90% to 100% when a photo is added; the number counts with it.
 */
export function CompletionRing({ percent }: { percent: number }) {
  const t = useTranslations('Onboarding.Finish.AllSet');
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  const isComplete = value >= 100;
  const shown = useCountUp(value);

  return (
    <div
      role="img"
      aria-label={t('ringLabel', { percent: value })}
      className="relative grid size-28 shrink-0 place-items-center"
    >
      <svg
        aria-hidden
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 -rotate-90"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-subtle"
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - shown / 100)}
          className={cn(
            'transition-[stroke] duration-300 ease-out',
            isComplete ? 'stroke-icon-success' : 'stroke-action-primary',
          )}
        />
      </svg>
      <span aria-hidden className="relative text-h2 font-bold text-fg tabular-nums">
        {t('ringValue', { percent: shown })}
      </span>
    </div>
  );
}
