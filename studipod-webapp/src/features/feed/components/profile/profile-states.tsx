'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { Bone, FULL_STATE } from '@/features/app-shell/components/page-states';
import { cn } from '@/lib/utilities/cn';

import type { FeedPerson } from '../../lib/types';
import { firstNameOf } from './profile-data';

/** Tiles in the loading grid: two rows on every screen. */
const SKELETON_TILES = 6;

/**
 * Loading (design "Profile — Loading"): the avatar, name, buttons and lines, four
 * collections, the tabs and two rows of squares, as grey shapes that breathe.
 */
export function ProfileSkeleton() {
  const t = useTranslations('Feed.PersonProfile.states');
  return (
    <div role="status" aria-busy="true" className="flex animate-fade-in flex-col gap-6 md:gap-8">
      <span className="sr-only">{t('loading')}</span>
      <div className="flex items-start gap-4 max-md:px-4 md:gap-6 lg:gap-16">
        <div className="flex shrink-0 justify-center md:w-40 lg:w-[290px]">
          <Bone className="size-[88px] rounded-full md:size-40" />
        </div>
        <div className="flex flex-1 flex-col gap-3 pt-1">
          <Bone className="h-5 w-40" />
          <Bone className="h-9 w-full max-w-[300px]" />
          <Bone className="h-4 w-full max-w-[320px]" />
          <Bone className="h-4 w-full max-w-[420px] max-md:hidden" />
          <Bone className="h-4 w-full max-w-[380px] max-md:hidden" />
          <Bone className="h-4 w-[260px] max-w-full max-md:hidden" />
        </div>
      </div>
      <div className="flex gap-4 max-md:px-4 md:gap-7 lg:pl-7">
        {[0, 1, 2, 3].map((index) => (
          <Bone key={index} className="size-[66px] rounded-full md:size-20" />
        ))}
      </div>
      <div className="flex justify-center gap-10 border-t border-line pt-4">
        {[0, 1, 2].map((index) => (
          <Bone key={index} className="h-3 w-16" />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-0.5 md:gap-1">
        {Array.from({ length: SKELETON_TILES }, (_, index) => (
          <Bone key={index} className="aspect-square w-full rounded-none" />
        ))}
      </div>
    </div>
  );
}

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
        'flex animate-pop flex-col items-center justify-center gap-2 px-6 text-center',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'mb-2 grid place-items-center rounded-full',
          tone === 'danger' ? 'size-14 bg-danger-bg text-icon-danger' : 'size-10 text-icon-strong',
        )}
      >
        <ShellIcon name={icon} size={tone === 'danger' ? 26 : 30} />
      </span>
      <h2 className="text-h4 font-semibold text-fg md:text-h3">{title}</h2>
      <p className="max-w-[420px] text-body-sm text-fg-secondary md:text-body-md">{body}</p>
      {action ? <div className="mt-3">{action}</div> : null}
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
      className={FULL_STATE}
      action={
        <Button size="md" onClick={onRetry}>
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
      className={FULL_STATE}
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
      className="min-h-[320px] border-t border-line py-16 md:min-h-[420px]"
    />
  );
}
