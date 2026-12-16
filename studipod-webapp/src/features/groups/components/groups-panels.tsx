'use client';

import Link from 'next/link';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { LongSelectField } from '@/components/ui/long-select-field';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useMyExams } from '@/features/examinations/hooks/use-exams';
import { ChoiceChips } from '@/features/sessions/components/choice-chips';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import type { GroupInvitation, GroupSummary } from '../api';
import {
  useAcceptInvitation,
  useDeclineInvitation,
  useDiscoverGroups,
  useGroupInvitations,
  useJoinGroup,
} from '../hooks/use-groups';
import { useGroupToasts } from './group-bits';
import { GroupCard } from './group-card';
import { GROUP_GRID, GroupsError, GroupsLoading, GroupsStateCard } from './groups-states';

const referenceOf = (error: unknown) =>
  isApiError(error) && error.requestId ? error.requestId.slice(0, 8).toUpperCase() : undefined;

/** My groups: every group the candidate is in, newest joined first. */
export function MyGroupsPanel({
  groups,
  onDiscover,
  onCreate,
}: {
  groups: readonly GroupSummary[];
  onDiscover: () => void;
  onCreate: () => void;
}) {
  const t = useTranslations('Groups');
  if (groups.length === 0) {
    return (
      <GroupsStateCard icon="groups" title={t('mine.emptyTitle')} body={t('mine.emptyBody')}>
        <Button variant="secondary" size="md" onClick={onCreate} className="h-12 md:h-10">
          <ShellIcon name="plus" size={18} />
          {t('createButton')}
        </Button>
        <Button size="md" onClick={onDiscover} className="h-12 md:h-10">
          <ShellIcon name="search" size={18} />
          {t('mine.emptyDiscover')}
        </Button>
      </GroupsStateCard>
    );
  }
  return (
    <ul aria-label={t('mine.listLabel')} className={cn(GROUP_GRID, 'enter-stagger')}>
      {groups.map((group) => (
        <GroupCard key={group.id} group={group} />
      ))}
    </ul>
  );
}

/** Invitations waiting for an answer: Accept joins, Decline (the inviter isn't told). */
export function InvitationsPanel() {
  const t = useTranslations('Groups');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const invitations = useGroupInvitations();
  const accept = useAcceptInvitation();
  const decline = useDeclineInvitation();
  const toasts = useGroupToasts();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (invitations.isError) {
    return (
      <GroupsError
        onRetry={() => void invitations.refetch()}
        isRetrying={invitations.isFetching}
        reference={referenceOf(invitations.error)}
      />
    );
  }
  if (!invitations.data) return <GroupsLoading count={2} />;
  if (invitations.data.length === 0) {
    return (
      <GroupsStateCard
        icon="mail"
        title={t('invitations.emptyTitle')}
        body={t('invitations.emptyBody')}
      />
    );
  }

  const answer = (invitation: GroupInvitation, isAccepting: boolean) => {
    setBusyId(invitation.id);
    const done = { onSettled: () => setBusyId(null) };
    if (isAccepting) {
      accept.mutate(invitation.id, {
        ...done,
        onSuccess: () =>
          toasts.success(
            'accepted',
            t('invitations.acceptedTitle', { name: invitation.group.name }),
            t('invitations.acceptedBody'),
          ),
        onError: (error) => toasts.failed('accepted', error),
      });
      return;
    }
    decline.mutate(invitation.id, {
      ...done,
      onSuccess: () =>
        toasts.success(
          'declined',
          t('invitations.declinedTitle'),
          t('invitations.declinedBody', {
            name: invitation.invitedBy?.fullName ?? invitation.group.name,
          }),
        ),
      onError: (error) => toasts.failed('declined', error),
    });
  };

  return (
    <ul aria-label={t('invitations.listLabel')} className={cn(GROUP_GRID, 'enter-stagger')}>
      {invitations.data.map((invitation) => {
        const when = format.relativeTime(new Date(invitation.createdAt), now);
        const isBusy = busyId === invitation.id;
        return (
          <GroupCard
            key={invitation.id}
            group={invitation.group}
            note={
              invitation.invitedBy
                ? t('invitations.invitedBy', { name: invitation.invitedBy.fullName, when })
                : t('invitations.invited', { when })
            }
            actions={
              <>
                <Button
                  variant="secondary"
                  size="md"
                  disabled={isBusy}
                  onClick={() => answer(invitation, false)}
                  className="h-11 flex-1 md:h-10"
                >
                  {t('invitations.decline')}
                </Button>
                <Button
                  size="md"
                  isLoading={isBusy && accept.isPending}
                  disabled={isBusy}
                  onClick={() => answer(invitation, true)}
                  className="h-11 flex-1 md:h-10"
                >
                  {t('invitations.accept')}
                </Button>
              </>
            }
          />
        );
      })}
    </ul>
  );
}

const ALL = 'all';

/** Exams shown as filter chips; more become a searchable menu. */
const EXAM_CHIPS_MAX = 6;

/** Discover: open groups for the candidate's exams (or one of them), biggest first. */
export function DiscoverPanel({ onCreate }: { onCreate: () => void }) {
  const t = useTranslations('Groups');
  const labelId = useId();
  const exams = useMyExams();
  const [examId, setExamId] = useState<string>(ALL);
  const discover = useDiscoverGroups(examId === ALL ? null : examId);
  const join = useJoinGroup();
  const toasts = useGroupToasts();
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const myExams = exams.data ?? [];
  const options = [
    { value: ALL, label: t('discover.allExams') },
    ...myExams.map((exam) => ({ value: exam.id, label: exam.name })),
  ];

  const joinGroup = (group: GroupSummary) => {
    setJoiningId(group.id);
    join.mutate(group.id, {
      onSettled: () => setJoiningId(null),
      onSuccess: () =>
        toasts.success(
          'joined',
          t('discover.joinedTitle', { name: group.name }),
          t('discover.joinedBody'),
        ),
      onError: (error) => toasts.failed('joined', error),
    });
  };

  // A few exams are chips; more (up to 1000) are a searchable menu.
  const filter =
    myExams.length > EXAM_CHIPS_MAX ? (
      <LongSelectField
        label={t('discover.examFilter')}
        placeholder={t('discover.allExams')}
        sheetTitle={t('discover.examFilter')}
        closeLabel={t('discover.close')}
        isCentredOnPhone
        searchPlaceholder={t('discover.examSearch')}
        moreLabel={(count) => t('discover.examMore', { count })}
        pinned={[options[0]!]}
        options={options.slice(1)}
        value={examId}
        onChange={setExamId}
        className="md:max-w-sm"
      />
    ) : myExams.length > 1 ? (
      <div className="flex flex-col gap-2">
        <span id={labelId} className="text-body-sm font-medium text-fg-secondary">
          {t('discover.examFilter')}
        </span>
        <ChoiceChips labelledBy={labelId} options={options} value={examId} onChange={setExamId} />
      </div>
    ) : null;

  const panel = (() => {
    if (exams.isSuccess && myExams.length === 0) {
      return (
        <GroupsStateCard
          icon="book"
          title={t('discover.noExamsTitle')}
          body={t('discover.noExamsBody')}
        >
          <Link
            href={SHELL_ROUTES.myExams}
            className={cn(buttonVariants({ size: 'md' }), 'h-12 md:h-10')}
          >
            {t('discover.noExamsAction')}
          </Link>
        </GroupsStateCard>
      );
    }
    if (discover.isError && !discover.data) {
      return (
        <GroupsError
          onRetry={() => void discover.refetch()}
          isRetrying={discover.isFetching}
          reference={referenceOf(discover.error)}
        />
      );
    }
    if (!discover.data) return <GroupsLoading />;
    const groups = discover.data.pages.flatMap((page) => page.items);
    const total = discover.data.pages[0]?.total ?? 0;
    if (groups.length === 0) {
      return (
        <GroupsStateCard
          icon="search"
          title={t('discover.emptyTitle')}
          body={t('discover.emptyBody')}
        >
          <Button size="md" onClick={onCreate} className="h-12 md:h-10">
            <ShellIcon name="plus" size={18} />
            {t('createButton')}
          </Button>
        </GroupsStateCard>
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <p aria-live="polite" className="text-body-sm text-fg-secondary">
          {t('discover.count', { count: total })}
        </p>
        <ul
          key={examId}
          aria-label={t('discover.listLabel')}
          aria-busy={discover.isPlaceholderData || undefined}
          className={cn(
            GROUP_GRID,
            'enter-stagger transition-opacity duration-200',
            discover.isPlaceholderData && 'opacity-60',
          )}
        >
          {groups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              actions={
                group.isFull ? null : (
                  <Button
                    size="md"
                    variant="secondary"
                    aria-label={t('card.joinLabel', { name: group.name })}
                    isLoading={joiningId === group.id}
                    loadingLabel={t('card.joining')}
                    disabled={joiningId !== null}
                    onClick={() => joinGroup(group)}
                    className="h-11 w-full md:h-10"
                  >
                    <ShellIcon name="plus" size={16} />
                    {t('card.join')}
                  </Button>
                )
              }
            />
          ))}
        </ul>
        {discover.hasNextPage ? (
          <Button
            variant="secondary"
            size="md"
            onClick={() => void discover.fetchNextPage()}
            isLoading={discover.isFetchingNextPage}
            loadingLabel={t('discover.loadingMore')}
            className="h-12 self-center md:h-10"
          >
            {t('discover.showMore')}
          </Button>
        ) : null}
      </div>
    );
  })();

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {filter}
      {panel}
    </div>
  );
}
