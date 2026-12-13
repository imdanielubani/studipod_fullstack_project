'use client';

import { useTranslations } from 'next-intl';

import { Bone } from '@/features/app-shell/components/page-states';
import { editFromSetupRoute } from '@/features/onboarding/lib/steps';
import { settingsHref } from '@/features/settings/lib/sections';
import { cn } from '@/lib/utilities/cn';

import type { HomeSummary, ProfileItem } from '../api/contract';
import { CARD, CardError, CardLink, LINK } from './home-card';

export type ProfileState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; profile: HomeSummary['profile'] };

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

type ProfileCardProps = {
  state: ProfileState;
  /** Opens the photo upload; without it, Add photo goes to Settings › Profile. */
  onAddPhoto?: () => void;
  className?: string;
};

/**
 * Profile completion (design "Profile completion"): ring, how much is left and a link to
 * the first thing missing (an onboarding step opens on its own and comes back to setup
 * complete; the photo opens its upload). Tablet and up. Loading shows a skeleton ring; a
 * failure stays inside the card with Try again.
 */
export function ProfileCard({ state, onAddPhoto, className }: ProfileCardProps) {
  const t = useTranslations('Home.profile');
  const shell = cn(CARD, 'hidden md:flex', className);

  if (state.status === 'loading') {
    return (
      <section aria-busy="true" aria-label={t('loading')} className={shell}>
        <div className="flex animate-fade-in items-center gap-4">
          <Bone className="size-16 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className="h-3.5 w-40" />
            <Bone className="h-3 w-full" />
            <Bone className="h-3 w-20" />
          </div>
        </div>
      </section>
    );
  }
  if (state.status === 'error') {
    return (
      <section aria-label={t('errorTitle')} className={shell}>
        <CardError title={t('errorTitle')} onRetry={state.retry} />
      </section>
    );
  }

  const { completion: percent, missing } = state.profile;
  const [first] = missing;
  let hint = t('done');
  if (first)
    hint =
      missing.length === 1 && first === 'photo'
        ? t('hint')
        : t('hintMany', { count: missing.length });

  return (
    <section aria-label={t('complete', { percent })} className={shell}>
      <div className="flex items-center gap-4">
        <CompletionRing percent={percent} />
        <div className="flex flex-col gap-1">
          <p className="text-body-md font-medium text-fg">{t('complete', { percent })}</p>
          <p className="text-body-sm text-fg-secondary">{hint}</p>
          {first ? <FixLink item={first} onAddPhoto={onAddPhoto} /> : null}
        </div>
      </div>
    </section>
  );
}

function FixLink({ item, onAddPhoto }: { item: ProfileItem; onAddPhoto?: () => void }) {
  const t = useTranslations('Home.profile.items');
  if (item !== 'photo') {
    return (
      <CardLink href={editFromSetupRoute(item)} className="self-start">
        {t(item)}
      </CardLink>
    );
  }
  if (!onAddPhoto) {
    return (
      <CardLink href={settingsHref('profile')} className="self-start">
        {t('photo')}
      </CardLink>
    );
  }
  return (
    <button
      type="button"
      onClick={onAddPhoto}
      aria-haspopup="dialog"
      className={cn(LINK, 'self-start')}
    >
      {t('photo')}
    </button>
  );
}
