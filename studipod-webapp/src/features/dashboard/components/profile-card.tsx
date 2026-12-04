'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { SAMPLE_PROFILE_COMPLETION } from '../lib/sample-home';
import { CARD, CardLink } from './home-card';

const RING_RADIUS = 29.12;
const RING_STROKE = 5.76;

/** 64px ring: the arc draws itself once from 12 o'clock (reduced motion: drawn already). */
function CompletionRing({ percent }: { percent: number }) {
  const circumference = 2 * Math.PI * RING_RADIUS;
  return (
    <span className="relative grid size-16 shrink-0 place-items-center">
      <svg aria-hidden viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle
          cx="32"
          cy="32"
          r={RING_RADIUS}
          fill="none"
          strokeWidth={RING_STROKE}
          className="stroke-subtle"
        />
        <circle
          cx="32"
          cy="32"
          r={RING_RADIUS}
          fill="none"
          strokeWidth={RING_STROKE}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
          className="stroke-action-primary motion-safe:animate-[ring-draw_700ms_var(--motion-ease-out)_backwards]"
          style={{ '--ring-from': circumference } as React.CSSProperties}
        />
      </svg>
      <span className="relative text-body-md font-medium text-fg">{percent}%</span>
    </span>
  );
}

/** Profile completion (design "Profile completion"): ring, what's missing, one link. Tablet and up. */
export function ProfileCard({ className }: { className?: string }) {
  const t = useTranslations('Home.profile');
  const percent = SAMPLE_PROFILE_COMPLETION;
  return (
    <section
      aria-label={t('complete', { percent })}
      className={cn(CARD, 'hidden md:flex', className)}
    >
      <div className="flex items-center gap-4">
        <CompletionRing percent={percent} />
        <div className="flex flex-col gap-1">
          <p className="text-body-md font-medium text-fg">{t('complete', { percent })}</p>
          <p className="text-body-sm text-fg-secondary">{t('hint')}</p>
          <CardLink href={SHELL_ROUTES.profile} className="self-start">
            {t('addPhoto')}
          </CardLink>
        </div>
      </div>
    </section>
  );
}
