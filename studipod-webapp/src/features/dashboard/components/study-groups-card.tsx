'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { GroupAvatar } from '@/features/groups/components/group-bits';
import { groupHref } from '@/features/groups/components/group-card';
import { cn } from '@/lib/utilities/cn';

import { withJoined, type HomeGroup, type JoinedGroup } from '../lib/home-view';
import { HOME_GROUPS_SHOWN } from '../lib/sample-home';
import { CARD, CardEmpty, CardError, CardHeader, CardLink, CardLoading } from './home-card';

export type GroupsState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; groups: readonly HomeGroup[] };

type StudyGroupsCardProps = {
  state: GroupsState;
  /** Joins an open group; the row turns into Open when the answer is `joined`. */
  onJoin: (group: HomeGroup) => Promise<'joined' | 'failed'>;
  className?: string;
};

/**
 * Study groups (design "Study groups"): groups for the candidate's exams with their size.
 * The ones they are in come first (invite-only ones too) and offer Open (its page and chat);
 * then open groups they could join, biggest first. Join adds them straight away and the row
 * then offers Open; a full group says so. With no groups for the exam yet, an empty state
 * points to Groups; loading shows skeleton rows; a failure stays inside the card with Try again.
 */
export function StudyGroupsCard({ state, onJoin, className }: StudyGroupsCardProps) {
  const t = useTranslations('Home.groups');
  const [joined, setJoined] = useState<readonly JoinedGroup[]>([]);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const groups = state.status === 'ready' ? withJoined(state.groups, joined) : [];
  const joinedIds = new Set(joined.map((entry) => entry.group.id));

  const join = async (group: HomeGroup, index: number) => {
    setJoiningId(group.id);
    try {
      if ((await onJoin(group)) === 'joined') {
        setJoined((list) => [...list, { group, index }]);
      }
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <section aria-labelledby="study-groups" className={cn(CARD, className)}>
      <CardHeader
        id="study-groups"
        title={t('title')}
        action={
          groups.length > 0 ? (
            <CardLink href={SHELL_ROUTES.groups}>{t('seeAll')}</CardLink>
          ) : undefined
        }
      />
      {state.status === 'loading' ? <CardLoading rows={4} label={t('loading')} /> : null}
      {state.status === 'error' ? (
        <CardError title={t('errorTitle')} onRetry={state.retry} />
      ) : null}
      {state.status === 'ready' && groups.length === 0 ? (
        <CardEmpty
          icon="groups"
          title={t('emptyTitle')}
          body={t('emptyBody')}
          action={{ href: SHELL_ROUTES.groups, label: t('browse') }}
          className="flex-1 justify-center"
        />
      ) : null}
      {groups.length > 0 ? (
        // A full list spreads down the column; a short one stays together at the top.
        <ul
          className={cn(
            'flex flex-col divide-y divide-line',
            groups.length >= HOME_GROUPS_SHOWN && 'flex-1 justify-between',
          )}
        >
          {groups.map((group, index) => (
            <GroupRow
              key={group.id}
              group={group}
              isJoined={group.isMember || joinedIds.has(group.id)}
              isJoining={joiningId === group.id}
              onJoin={() => void join(group, index)}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

type GroupRowProps = {
  group: HomeGroup;
  isJoined: boolean;
  isJoining: boolean;
  onJoin: () => void;
};

function GroupRow({ group, isJoined, isJoining, onJoin }: GroupRowProps) {
  const t = useTranslations('Home.groups');
  const openRef = useRef<HTMLAnchorElement>(null);
  // Groups they were already in show Open from the start: only a join made here moves focus.
  const wasJoined = useRef(isJoined);
  // Join is disabled while it runs, which drops focus: pick it up on Open once joined.
  useEffect(() => {
    if (wasJoined.current || !isJoined) return;
    wasJoined.current = true;
    if (document.activeElement === document.body) openRef.current?.focus();
  }, [isJoined]);

  let action = (
    <Button
      size="sm"
      onClick={onJoin}
      isLoading={isJoining}
      loadingLabel={t('joining')}
      aria-label={t('joinLabel', { name: group.name })}
    >
      {t('join')}
    </Button>
  );
  if (isJoined) {
    action = (
      <PrefetchLink
        ref={openRef}
        href={groupHref(group.id)}
        aria-label={t('openLabel', { name: group.name })}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'animate-pop')}
      >
        {t('open')}
      </PrefetchLink>
    );
  } else if (group.isFull) {
    action = (
      <span className="rounded-full bg-subtle px-2 py-0.5 text-caption font-medium text-fg-secondary">
        <span aria-hidden>{t('full')}</span>
        <span className="sr-only">{t('fullLabel', { name: group.name })}</span>
      </span>
    );
  }

  return (
    <li className="flex animate-fade-in items-center gap-3 py-3 first:pt-0 last:pb-0">
      <GroupAvatar id={group.id} initials={group.initials} size={40} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate text-body-md font-medium text-fg">{group.name}</p>
        <p className="text-caption text-fg-secondary">{t('members', { count: group.members })}</p>
      </div>
      {action}
    </li>
  );
}
