'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { Bone } from '@/features/app-shell/components/page-states';
import { cn } from '@/lib/utilities/cn';

import type { FeedPerson } from '../../lib/types';
import { firstNameOf } from './profile-links';

/** Tiles in the loading grid: two rows on every screen. */
const SKELETON_TILES = 6;
const FOUR = [0, 1, 2, 3] as const;
const THREE = [0, 1, 2] as const;

/** Phones: the avatar beside three stat blocks, four lines and three buttons. */
function PhoneHeaderBones() {
  return (
    <div className="flex flex-col gap-3 px-4 pt-4 md:hidden">
      <div className="flex items-center gap-5">
        <Bone className="size-[88px] shrink-0 rounded-full" />
        {THREE.map((index) => (
          <Bone key={index} className="h-8 w-14 rounded-sm" />
        ))}
      </div>
      <Bone className="h-3.5 w-[140px] rounded-sm" />
      <Bone className="h-3.5 w-[220px] rounded-sm" />
      <Bone className="h-3.5 w-[300px] max-w-full rounded-sm" />
      <Bone className="h-3.5 w-[260px] rounded-sm" />
      <div className="flex gap-1.5">
        {THREE.map((index) => (
          <Bone key={index} className="h-[34px] flex-1 rounded-md" />
        ))}
      </div>
    </div>
  );
}

/** Tablet and desktop: the photo column, then the name, buttons and four lines. */
function WideHeaderBones() {
  return (
    <div className="flex items-start pb-8 max-md:hidden">
      <div className="flex w-[200px] shrink-0 justify-center lg:w-[290px]">
        <Bone className="size-40 rounded-full" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4 pt-2">
        <Bone className="h-6 w-[200px] rounded-sm" />
        <Bone className="h-9 w-[300px] max-w-full rounded-sm" />
        <Bone className="h-[18px] w-[320px] max-w-full rounded-sm" />
        <Bone className="h-4 w-[420px] max-w-full rounded-sm" />
        <Bone className="h-4 w-[380px] max-w-full rounded-sm" />
        <Bone className="h-4 w-[260px] max-w-full rounded-sm" />
      </div>
    </div>
  );
}

/**
 * Loading (design "Profile — Loading"): the avatar, name, buttons and lines, four
 * collections, the tabs and two rows of squares, as grey shapes that breathe.
 */
export function ProfileSkeleton() {
  const t = useTranslations('Feed.PersonProfile.states');
  return (
    <div role="status" aria-busy="true" className="flex animate-fade-in flex-col">
      <span className="sr-only">{t('loading')}</span>
      <PhoneHeaderBones />
      <WideHeaderBones />
      <div className="flex gap-3 p-4 md:gap-7 md:px-6 md:pt-0 md:pb-8">
        {FOUR.map((index) => (
          <Bone key={index} className="size-16 rounded-full md:size-20" />
        ))}
      </div>
      <div className="flex h-11 justify-center gap-10 py-4 max-md:invisible lg:gap-[60px]">
        {THREE.map((index) => (
          <Bone key={index} className="h-3 w-[70px] rounded-sm" />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-[3px] md:gap-1">
        {Array.from({ length: SKELETON_TILES }, (_, index) => (
          <Bone key={index} className="aspect-square w-full rounded-none" />
        ))}
      </div>
    </div>
  );
}

/**
 * Couldn’t load and Not available fill the page and sit in its middle (design "Profile —
 * Error"): between the top bar and the tab bar on phones, the page margins elsewhere.
 */
const FULL_PAGE =
  'max-md:-mt-4 md:gap-3 md:pt-30 min-h-[calc(100dvh-120px-env(safe-area-inset-bottom))] md:min-h-[calc(100dvh-113px)] lg:min-h-[calc(100dvh-136px)]';

type CentredStateProps = {
  icon: 'alert' | 'user' | 'ban';
  tone: 'danger' | 'plain';
  title: string;
  body: string;
  action?: ReactNode;
  className?: string;
};

function CentredState({ icon, tone, title, body, action, className }: CentredStateProps) {
  return (
    <section
      className={cn(
        'flex animate-pop flex-col items-center justify-center gap-3 px-6 text-center md:gap-2.5',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid place-items-center rounded-full',
          tone === 'danger' ? 'size-16 bg-danger-bg text-icon-danger' : 'size-8 text-icon-strong',
          icon === 'user' && 'size-10',
        )}
      >
        <ShellIcon name={icon} size={tone === 'danger' ? 28 : icon === 'user' ? 40 : 32} />
      </span>
      <h2 className="text-h4 font-semibold text-fg md:text-h3">{title}</h2>
      <p className="max-w-[440px] text-body-sm text-fg-secondary md:text-body-md">{body}</p>
      {action ? <div className="max-md:w-full">{action}</div> : null}
    </section>
  );
}

/** Couldn't load (design "Profile — Error"): the red alert and Try again. */
export function ProfileError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Feed.PersonProfile.states');
  return (
    <CentredState
      icon="alert"
      tone="danger"
      title={t('errorTitle')}
      body={t('errorBody')}
      className={FULL_PAGE}
      action={
        <Button size="md" onClick={onRetry} className="max-md:h-12 max-md:w-full">
          <ShellIcon name="refresh" size={16} />
          {t('tryAgain')}
        </Button>
      }
    />
  );
}

/** A closed account or a broken link (design "Profile — Not available"). */
export function ProfileUnavailable({ title, body }: { title?: string; body?: string }) {
  const t = useTranslations('Feed.PersonProfile.states');
  return (
    <CentredState
      icon="user"
      tone="plain"
      title={title ?? t('unavailableTitle')}
      body={body ?? t('unavailableBody')}
      className={FULL_PAGE}
    />
  );
}

/** In place of the tabs while you block someone (design "Blocked by you"). */
export function BlockedNotice({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.PersonProfile.blocked');
  return (
    <CentredState
      icon="ban"
      tone="plain"
      title={t('title', { name: person.name })}
      body={t('body', { firstName: firstNameOf(person) })}
      className="min-h-[443px] border-t border-line px-8 py-12 max-md:-mt-3 md:min-h-[632px] md:px-0"
    />
  );
}
