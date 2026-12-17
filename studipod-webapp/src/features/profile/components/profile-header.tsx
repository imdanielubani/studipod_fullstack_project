'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { EDIT_FROM_PROFILE_HREF } from '@/features/settings/hooks/use-return-to-profile';
import { cn } from '@/lib/utilities/cn';

import { SAMPLE_HIGHLIGHTS } from '../lib/sample-profile';
import type { OwnProfile } from './use-own-profile-view';

const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';
const BUTTON = cn(
  'flex h-9 items-center justify-center gap-1.5 rounded-lg bg-subtle px-4 text-body-md font-medium text-fg',
  'transition-colors duration-150 ease-out hover:bg-line active:bg-line motion-reduce:transition-none',
  FOCUS,
);

/** The photo, or the initials on brand blue, inside a thin white and grey ring. */
function ProfileAvatar({ profile, className }: { profile: OwnProfile; className: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const hasPhoto = profile.photoUrl !== null && profile.photoUrl !== failedUrl;
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 animate-pop place-items-center rounded-full border border-line bg-surface p-1',
        className,
      )}
    >
      {hasPhoto ? (
        // A photo from the public storage bucket, already sized by the backend.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={profile.photoUrl ?? ''}
          alt=""
          onError={() => setFailedUrl(profile.photoUrl)}
          className="size-full rounded-full object-cover"
        />
      ) : (
        <span className="grid size-full place-items-center rounded-full bg-brand-primary font-bold text-white">
          {profile.initials}
        </span>
      )}
    </span>
  );
}

function useShareProfile() {
  const t = useTranslations('Profile.share');
  const dismiss = useTranslations('Profile')('dismiss');
  return () => {
    const failed = () =>
      notify.error({
        id: 'share-profile',
        title: t('failedTitle'),
        description: t('failedBody'),
        dismissLabel: dismiss,
      });
    const copy = navigator.clipboard?.writeText(`${window.location.origin}${SHELL_ROUTES.profile}`);
    if (!copy) {
      failed();
      return;
    }
    copy.then(
      () =>
        notify.success({
          id: 'share-profile',
          title: t('copiedTitle'),
          description: t('copiedBody'),
          dismissLabel: dismiss,
        }),
      failed,
    );
  };
}

function Stats({ profile, className }: { profile: OwnProfile; className?: string }) {
  const t = useTranslations('Profile.stats');
  const items = [
    { id: 'posts', count: profile.posts, label: t('posts', { count: profile.posts }) },
    {
      id: 'followers',
      count: profile.followers,
      label: t('followers', { count: profile.followers }),
    },
    { id: 'following', count: profile.following, label: t('following') },
  ];
  return (
    <dl aria-label={t('label')} className={className}>
      {items.map((item) => (
        <div
          key={item.id}
          className="flex items-baseline gap-1 max-md:flex-1 max-md:flex-col max-md:items-center max-md:gap-0"
        >
          <dt className="sr-only">{item.label}</dt>
          <dd className="text-body-md font-semibold text-fg max-md:text-h4">{item.count}</dd>
          <dd aria-hidden className="text-body-md text-fg max-md:text-body-sm">
            {item.label}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Details({ profile }: { profile: OwnProfile }) {
  return (
    <div className="flex flex-col gap-1">
      {profile.studyLine ? (
        <p className="text-body-md font-semibold text-fg max-md:font-normal max-md:text-fg-secondary">
          {profile.studyLine}
        </p>
      ) : null}
      {profile.bio ? <p className="max-w-[460px] text-body-md text-fg">{profile.bio}</p> : null}
      {profile.place ? (
        <p className="flex items-center gap-1.5 text-body-sm text-fg-secondary">
          <ShellIcon name="globe" size={14} />
          {profile.place}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Who you are (design "Profile header"): avatar, name, Edit profile, Share profile and
 * Settings, your numbers, profession and exam, bio and where you live. Phones: the avatar
 * beside the numbers, then the rest, with Edit and Share as two equal buttons.
 */
export function ProfileHeader({ profile }: { profile: OwnProfile }) {
  const t = useTranslations('Profile');
  const share = useShareProfile();
  return (
    <header className="flex flex-col gap-4">
      {/* Tablet and desktop */}
      <div className="flex items-start gap-6 max-md:hidden lg:gap-16">
        <div className="flex w-40 shrink-0 justify-center lg:w-[290px]">
          <ProfileAvatar profile={profile} className="size-40 text-[56px]" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-5 pt-1">
          <h1 className="text-h3 font-semibold text-fg">{profile.name}</h1>
          <div className="flex flex-wrap gap-2">
            <Link href={EDIT_FROM_PROFILE_HREF} className={BUTTON}>
              {t('editProfile')}
            </Link>
            <button type="button" onClick={share} className={cn(BUTTON, 'cursor-pointer')}>
              {t('shareProfile')}
            </button>
            <Link href={SHELL_ROUTES.settings} className={BUTTON}>
              <ShellIcon name="settings" size={16} />
              {t('settings')}
            </Link>
          </div>
          <Stats profile={profile} className="flex gap-9" />
          <Details profile={profile} />
        </div>
      </div>

      {/* Phones */}
      <div className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center gap-4">
          <ProfileAvatar profile={profile} className="size-[88px] text-h2" />
          <Stats profile={profile} className="flex flex-1" />
        </div>
        <div className="flex flex-col gap-0.5">
          <h1 className="text-body-md font-semibold text-fg">{profile.name}</h1>
          <Details profile={profile} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link href={EDIT_FROM_PROFILE_HREF} className={cn(BUTTON, 'text-body-sm')}>
            {t('editProfile')}
          </Link>
          <button
            type="button"
            onClick={share}
            className={cn(BUTTON, 'cursor-pointer text-body-sm')}
          >
            {t('shareProfile')}
          </button>
        </div>
      </div>
    </header>
  );
}

/** Pinned collections (design "Highlights"): Physics, Mock orals and New. */
export function Highlights() {
  const t = useTranslations('Profile.highlights');
  const dismiss = useTranslations('Profile')('dismiss');
  const ring = 'grid size-[66px] place-items-center rounded-full md:size-20';
  return (
    <ul aria-label={t('label')} className="flex enter-stagger gap-4 md:gap-9 lg:pl-7">
      {SAMPLE_HIGHLIGHTS.map((highlight) => (
        <li key={highlight.id} className="flex w-[66px] flex-col items-center gap-2 md:w-20">
          <span className={cn(ring, 'border border-line bg-surface p-[3px]')}>
            <span className="relative size-full overflow-hidden rounded-full">
              <Image src={highlight.src} alt="" fill sizes="80px" className="object-cover" />
            </span>
          </span>
          <span className="text-caption font-medium text-fg">{t(highlight.id)}</span>
        </li>
      ))}
      <li className="flex w-[66px] flex-col items-center gap-2 md:w-20">
        <button
          type="button"
          aria-label={t('newLabel')}
          onClick={() =>
            notify.info({
              id: 'new-highlight',
              title: t('soonTitle'),
              description: t('soonBody'),
              dismissLabel: dismiss,
            })
          }
          className={cn(
            ring,
            'cursor-pointer border border-dashed border-line-strong bg-subtle text-icon transition-colors duration-150 ease-out hover:bg-line',
            FOCUS,
          )}
        >
          <ShellIcon name="plus" size={26} />
        </button>
        <span aria-hidden className="text-caption font-medium text-fg">
          {t('new')}
        </span>
      </li>
    </ul>
  );
}
