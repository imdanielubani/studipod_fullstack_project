'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { newSessionHref, SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useLiveMessages } from '@/features/messaging/hooks/use-live-messages';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import type { FeedPerson } from '../../lib/types';
import { messageHref } from './profile-data';
import { ProfileMenu, type ProfileMenuItem } from './profile-menu';
import { useFollowState, useProfileActions } from './use-profile-actions';

const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';

/** Header buttons (design "Profile header"): 36px, radius 8, grey unless they say otherwise. */
export const HEADER_BUTTON = cn(
  'flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-4 text-body-md font-medium whitespace-nowrap',
  'transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none',
  'max-md:h-[34px] max-md:flex-1 max-md:gap-1 max-md:px-3 max-md:text-caption',
  FOCUS,
);
const GREY = 'bg-subtle text-fg hover:bg-line';
const PRIMARY = 'bg-action-primary text-on-brand hover:bg-action-hover';

type FollowingAction = 'mute' | 'unfollow';

function FollowControl({ person, onUnfollow }: { person: FeedPerson; onUnfollow: () => void }) {
  const t = useTranslations('Feed.PersonProfile');
  const tm = useTranslations('Feed.ProfileMenu');
  const { state, press } = useFollowState(person);
  const isMuted = useFeedStore((store) => !!store.muted[person.id]);
  const actions = useProfileActions(person);

  if (state === 'following') {
    const items: readonly ProfileMenuItem<FollowingAction>[] = [
      {
        id: 'mute',
        label: isMuted ? tm('unmutePosts') : tm('mutePosts'),
        icon: isMuted ? 'volume' : 'volume-off',
      },
      { id: 'unfollow', label: tm('unfollow'), icon: 'x', isDanger: true, dividerBefore: true },
    ];
    return (
      <div className="max-md:flex-1 [&>div]:max-md:w-full">
        <ProfileMenu
          label={t('followingOptions', { name: person.name })}
          sheetTitle={person.name}
          items={items}
          align="start"
          onSelect={(action) => (action === 'mute' ? actions.toggleMute() : onUnfollow())}
          triggerClassName={cn(HEADER_BUTTON, GREY, 'w-full')}
        >
          {t('following')}
          <ShellIcon name="chev" size={16} className="max-md:size-3.5" />
        </ProfileMenu>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-label={
        state === 'requested'
          ? t('cancelRequestName', { name: person.name })
          : t('followName', { name: person.name })
      }
      onClick={press}
      className={cn(HEADER_BUTTON, state === 'requested' ? GREY : PRIMARY)}
    >
      <span key={state} className="inline-block animate-fade-in">
        {state === 'requested' ? t('requested') : t('follow')}
      </span>
    </button>
  );
}

type MoreAction = 'share' | 'copy' | 'mute' | 'report' | 'block';

/** The ⋯ menu (design "More menu", "More (sheet)"): share, copy link, mute, report, block. */
export function MoreMenu({
  person,
  triggerClassName,
}: {
  person: FeedPerson;
  triggerClassName?: string;
}) {
  const t = useTranslations('Feed.ProfileMenu');
  const tp = useTranslations('Feed.PersonProfile');
  const open = useFeedUi((state) => state.open);
  const isMuted = useFeedStore((store) => !!store.muted[person.id]);
  const actions = useProfileActions(person);
  const name = person.name;
  const items: readonly ProfileMenuItem<MoreAction>[] = [
    { id: 'share', label: t('shareProfile'), icon: 'send' },
    { id: 'copy', label: t('copyLink'), icon: 'link' },
    {
      id: 'mute',
      label: isMuted ? t('unmute', { name }) : t('mute', { name }),
      icon: isMuted ? 'volume' : 'volume-off',
    },
    { id: 'report', label: t('report'), icon: 'alert', isDanger: true, dividerBefore: true },
    { id: 'block', label: t('block', { name }), icon: 'ban', isDanger: true },
  ];
  const onSelect = (action: MoreAction) => {
    const target = { type: 'profile' as const, id: person.id };
    if (action === 'share') open({ kind: 'share', target });
    else if (action === 'copy') actions.copyLink();
    else if (action === 'mute') actions.toggleMute();
    else if (action === 'report') open({ kind: 'report', target });
    else open({ kind: 'block', personId: person.id });
  };
  return (
    <ProfileMenu
      label={tp('more', { name })}
      items={items}
      onSelect={onSelect}
      triggerClassName={
        triggerClassName ??
        cn(
          'grid size-9 cursor-pointer place-items-center rounded-lg text-fg transition-colors duration-150 ease-out hover:bg-subtle',
          FOCUS,
        )
      }
    >
      <ShellIcon name="more" size={20} />
    </ProfileMenu>
  );
}

/** With the API: Message opens your chat with them, starting one if there's none. */
function LiveMessageButton({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.PersonProfile');
  const tm = useTranslations('Messages');
  const messages = useLiveMessages();
  const router = useRouter();
  const [isOpening, setIsOpening] = useState(false);
  const open = async () => {
    setIsOpening(true);
    try {
      const conversationId = await messages.start(person.id);
      router.push(`${SHELL_ROUTES.messages}/${conversationId}` as Route);
    } catch {
      setIsOpening(false);
      notify.error({
        id: 'profile-message',
        title: tm('toasts.startFailedTitle'),
        description: tm('toasts.startFailedBody'),
        dismissLabel: tm('toastDismiss'),
      });
    }
  };
  return (
    <button
      type="button"
      onClick={() => void open()}
      disabled={isOpening}
      aria-busy={isOpening}
      className={cn(HEADER_BUTTON, GREY)}
    >
      {t('message')}
    </button>
  );
}

type PersonActionsProps = { person: FeedPerson; onUnfollow: () => void };

/**
 * Follow (or Following, Requested), Message, Schedule a session for partners, and ⋯ on
 * tablet and desktop. Phones share the width between the first three; ⋯ sits in the top bar.
 */
export function PersonActions({ person, onUnfollow }: PersonActionsProps) {
  const t = useTranslations('Feed.PersonProfile');
  const isPartner = person.relationship === 'partner';
  return (
    <div className="flex items-center gap-1.5 md:gap-2">
      <FollowControl person={person} onUnfollow={onUnfollow} />
      {isFeedLive() ? (
        <LiveMessageButton person={person} />
      ) : (
        <Link href={messageHref(person.id)} className={cn(HEADER_BUTTON, GREY)}>
          {t('message')}
        </Link>
      )}
      {isPartner ? (
        <Link
          href={newSessionHref(person.id)}
          className={cn(HEADER_BUTTON, 'bg-brand-soft text-link hover:bg-info-subtle')}
        >
          <ShellIcon name="calendar" size={16} />
          <span className="max-md:hidden">{t('schedule')}</span>
          <span className="md:hidden">{t('scheduleShort')}</span>
        </Link>
      ) : null}
      <div className="max-md:hidden">
        <MoreMenu person={person} />
      </div>
    </div>
  );
}

/**
 * Blocked (design "Profile/Block button"): one full-width button in place of Follow and
 * Message. Unblock on grey while blocked; Block on rose otherwise.
 */
export function BlockToggle({ person, isBlocked }: { person: FeedPerson; isBlocked: boolean }) {
  const t = useTranslations('Feed.PersonProfile.blocked');
  const open = useFeedUi((state) => state.open);
  const actions = useProfileActions(person);
  return (
    <button
      type="button"
      onClick={() => (isBlocked ? actions.unblock() : open({ kind: 'block', personId: person.id }))}
      className={cn(
        'flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] px-4 text-body-md font-medium transition-colors duration-150 ease-out md:h-10',
        isBlocked
          ? 'bg-subtle text-fg hover:bg-line'
          : 'bg-danger-bg text-danger-fg hover:bg-danger-subtle',
        FOCUS,
      )}
    >
      <ShellIcon
        name="ban"
        size={18}
        className={isBlocked ? 'text-icon-strong' : 'text-icon-danger'}
      />
      {isBlocked ? t('unblock') : t('block')}
    </button>
  );
}
