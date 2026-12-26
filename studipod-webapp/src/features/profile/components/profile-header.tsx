'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { ViewablePhoto } from '@/components/ui/photo-viewer';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import {
  ProfileStats,
  type ConnectionList,
} from '@/features/feed/components/profile/profile-stats';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { ProfileStoryRing } from '@/features/feed/components/stories/profile-story-ring';
import { useStoryRing } from '@/features/feed/hooks/use-story-queries';
import { ME_ID } from '@/features/feed/lib/feed-people';
import { EDIT_FROM_PROFILE_HREF } from '@/features/settings/hooks/use-return-to-profile';
import { cn } from '@/lib/utilities/cn';

import { CreateButton } from './create-button';
import type { OwnProfile } from './use-own-profile-view';

const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';
const BUTTON = cn(
  'flex h-9 items-center justify-center gap-1.5 rounded-md bg-subtle px-4 text-body-md font-medium text-fg',
  'transition-colors duration-150 ease-out hover:bg-line active:bg-line motion-reduce:transition-none',
  FOCUS,
);

/** Phones: 34px high with 12px labels (design "Mobile / Account — Your profile"). */
const PHONE_BUTTON = 'h-[34px] px-3 text-caption font-medium';

/**
 * The photo, or the initials on brand blue, inside a thin white and grey ring. With stories
 * the ring turns blue and rose (grey once you've watched them all) and plays them; without
 * stories, clicking your photo opens it large.
 */
function ProfileAvatar({ profile, className }: { profile: OwnProfile; className: string }) {
  const { hasStories } = useStoryRing(ME_ID, 'you');
  if (!hasStories) {
    return (
      <ViewablePhoto photoUrl={profile.photoUrl} name={profile.name}>
        <ProfilePhoto profile={profile} className={className} />
      </ViewablePhoto>
    );
  }
  return (
    <ProfileStoryRing
      person={{ id: ME_ID, name: profile.name, relationship: 'you' }}
      className={className}
    >
      <ProfilePhoto profile={profile} className={className} />
    </ProfileStoryRing>
  );
}

function ProfilePhoto({ profile, className }: { profile: OwnProfile; className: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const hasPhoto = profile.photoUrl !== null && profile.photoUrl !== failedUrl;
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 animate-pop place-items-center rounded-full border border-line bg-surface p-[3px] md:p-1',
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

/** Share profile: the same "Share your profile" popup as on anyone's profile (partners, groups, Copy link). */
function useShareProfile() {
  const open = useFeedUi((state) => state.open);
  return () => open({ kind: 'share', target: { type: 'profile', id: ME_ID } });
}

/** Profession and exam, bio and place: 14px on tablet and desktop, 13px and 12px on phones. */
function Details({ profile }: { profile: OwnProfile }) {
  return (
    <>
      {profile.studyLine ? (
        <p className="text-body-sm text-fg-secondary md:text-body-md md:font-medium md:text-fg">
          {profile.studyLine}
        </p>
      ) : null}
      {profile.bio ? (
        <p className="text-body-sm text-fg md:max-w-[480px] md:text-body-md">{profile.bio}</p>
      ) : null}
      {profile.place ? (
        <p className="flex items-center gap-1 text-caption text-fg-secondary md:text-body-sm">
          <ShellIcon name="globe" size={14} className="max-md:size-3" />
          {profile.place}
        </p>
      ) : null}
    </>
  );
}

/**
 * Who you are (design 20B · Feed, 10 · "Your profile"): avatar, name, Edit profile, Share
 * profile and Settings, your numbers (followers and following open their lists), profession
 * and exam, bio and where you live. Phones: the avatar
 * beside the numbers, then the rest, with Edit and Share as two equal buttons.
 */
type ProfileHeaderProps = {
  profile: OwnProfile;
  /** Followers or following: a popup on tablet and desktop (phones open their pages). */
  onOpenList: (list: ConnectionList) => void;
};

export function ProfileHeader({ profile, onOpenList }: ProfileHeaderProps) {
  const t = useTranslations('Profile');
  const share = useShareProfile();
  const stats = {
    personId: ME_ID,
    posts: profile.posts,
    followers: profile.followers,
    following: profile.following,
    onOpen: onOpenList,
  };
  return (
    <header className="flex flex-col gap-4">
      {/* Tablet and desktop */}
      <div className="flex items-start max-md:hidden">
        <div className="flex w-[200px] shrink-0 justify-center lg:w-[290px]">
          <ProfileAvatar profile={profile} className="size-40 text-[56px]" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 pt-2">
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
            <CreateButton className={cn(BUTTON, 'w-9 px-0')} />
          </div>
          <ProfileStats {...stats} />
          <div className="flex flex-col gap-1">
            <Details profile={profile} />
          </div>
        </div>
      </div>

      {/* Phones */}
      <div className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center gap-5">
          <ProfileAvatar
            profile={profile}
            className="size-[88px] text-[27px] tracking-[-0.015em]"
          />
          <ProfileStats {...stats} className="flex-1" />
        </div>
        <div className="flex flex-col gap-[3px]">
          <h1 className="text-body-md font-medium text-fg">{profile.name}</h1>
          <Details profile={profile} />
        </div>
        <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
          <Link href={EDIT_FROM_PROFILE_HREF} className={cn(BUTTON, PHONE_BUTTON)}>
            {t('editProfile')}
          </Link>
          <button
            type="button"
            onClick={share}
            className={cn(BUTTON, PHONE_BUTTON, 'cursor-pointer')}
          >
            {t('shareProfile')}
          </button>
          <CreateButton className={cn(BUTTON, PHONE_BUTTON, 'w-[34px] px-0')} />
        </div>
      </div>
    </header>
  );
}
