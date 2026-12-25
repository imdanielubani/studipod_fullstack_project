'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useFormatter, useTimeZone, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Bone, PageNotFound } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { ActionMenu, type ActionMenuItem } from '@/features/messaging/components/action-menu';
import { Pill } from '@/features/matching/components/partner-bits';
import { usePartnersListPrefetch } from '@/features/matching/hooks/use-partners-prefetch';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import type { GroupDetail } from '../api';
import { useGroup } from '../hooks/use-groups';
import { canReportGroup } from '../lib/group-abilities';
import { groupProblemOf } from '../lib/group-problems';
import { CARD, GroupAvatar, RoleBadge } from './group-bits';
import { AboutSection, GroupBanner, MembersSection, PendingSection } from './group-sections';
import { GroupsError } from './groups-states';
import { useGroupActions } from './use-group-actions';
import { dayPartsAt, numericDay } from '@/lib/utilities/date-preferences';

type GroupMenuAction = 'edit' | 'report' | 'leave' | 'delete';

/**
 * A study group's page: what it is for, Open chat, its members (members only) and, driven by
 * the API's `can`, Invite partners, Edit, member roles, Leave and Delete. Report group is
 * for members who aren't the owner and for visitors to an open group. Visitors to an open
 * group see Join; someone invited sees Accept and Decline. A group they can't see is the
 * in-shell Page not found.
 */
export function GroupDetailScreen({ groupId }: { groupId: string }) {
  const t = useTranslations('Groups.detail');
  const query = useGroup(groupId);
  const group = query.data;

  usePhonePageHeader({
    title: group?.name ?? t('phoneTitle'),
    backHref: SHELL_ROUTES.groups,
    hasTabBar: false,
  });

  if (query.isError && !group) {
    if (groupProblemOf(query.error) === 'notFound') return <PageNotFound />;
    const reference = isApiError(query.error) ? query.error.requestId : undefined;
    return (
      <div className="flex min-h-full flex-col gap-4 md:gap-5">
        <Breadcrumb name={t('phoneTitle')} />
        <GroupsError
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
          reference={reference?.slice(0, 8).toUpperCase()}
        />
      </div>
    );
  }
  if (!group) return <GroupLoading />;
  return <GroupView group={group} />;
}

function Breadcrumb({ name }: { name: string }) {
  const t = useTranslations('Groups.detail');
  return (
    <nav aria-label={t('back')} className="hidden md:block">
      <ol className="flex items-center gap-2 text-body-md">
        <li>
          <Link
            href={SHELL_ROUTES.groups}
            className="rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('back')}
          </Link>
        </li>
        <li aria-hidden>
          <ShellIcon name="chev-right" size={16} className="text-icon" />
        </li>
        <li aria-current="page" className="truncate text-fg">
          {name}
        </li>
      </ol>
    </nav>
  );
}

function GroupLoading() {
  const t = useTranslations('Groups.detail');
  return (
    <div role="status" aria-label={t('loading')} className="flex flex-col gap-4 md:gap-5">
      <Bone className="hidden h-5 w-40 md:block" />
      <div className={cn(CARD, 'flex flex-col gap-4 p-5')}>
        <div className="flex items-center gap-4">
          <Bone className="size-16 shrink-0 rounded-2xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className="h-6 w-1/2" />
            <Bone className="h-3 w-1/3" />
          </div>
        </div>
        <Bone className="h-10 w-full md:w-72" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className={cn(CARD, 'flex flex-col gap-3 p-5')}>
          {[0, 1, 2, 3].map((index) => (
            <Bone key={index} className="h-10 w-full" />
          ))}
        </div>
        <div className={cn(CARD, 'flex flex-col gap-3 p-5')}>
          <Bone className="h-4 w-1/3" />
          <Bone className="h-16 w-full" />
        </div>
      </div>
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

function GroupView({ group }: { group: GroupDetail }) {
  const t = useTranslations('Groups');
  const format = useFormatter();
  const timeZone = useTimeZone();
  const actions = useGroupActions(group);
  // Invite partners lists your partners: they start loading when its button is touched.
  const inviteIntent = usePartnersListPrefetch();
  const isMember = group.myRole !== null;
  const isSuspended = group.status === 'suspended';
  const canReport = canReportGroup(group);

  const menu: ActionMenuItem<GroupMenuAction>[] = useMemo(
    () => [
      ...(group.can.edit
        ? [{ id: 'edit' as const, label: t('detail.edit'), icon: 'pencil' as const }]
        : []),
      ...(canReport
        ? [
            {
              id: 'report' as const,
              label: t('detail.report'),
              icon: 'alert' as const,
              isDanger: true,
              dividerBefore: group.can.edit,
            },
          ]
        : []),
      ...(group.can.leave
        ? [
            {
              id: 'leave' as const,
              label: t('detail.leave'),
              icon: 'logout' as const,
              isDanger: true,
              dividerBefore: group.can.edit && !canReport,
            },
          ]
        : []),
      ...(group.can.delete
        ? [
            {
              id: 'delete' as const,
              label: t('detail.delete'),
              icon: 'trash' as const,
              isDanger: true,
            },
          ]
        : []),
    ],
    [group.can.edit, group.can.leave, group.can.delete, canReport, t],
  );
  const onMenu = (action: GroupMenuAction) => {
    if (action === 'edit') actions.onEdit();
    if (action === 'report') actions.onReport();
    if (action === 'leave') actions.onLeave();
    if (action === 'delete') actions.onDelete();
  };

  const created =
    numericDay(dayPartsAt(new Date(group.createdAt), timeZone)) ??
    format.dateTime(new Date(group.createdAt), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  const chatHref = group.conversationId
    ? (`${SHELL_ROUTES.messages}/${encodeURIComponent(group.conversationId)}` as Route)
    : null;

  const visitorNote =
    !isMember && !group.myInvitationId && !group.can.join
      ? group.visibility === 'inviteOnly'
        ? t('detail.inviteOnlyNote')
        : group.isFull
          ? t('detail.fullNote')
          : null
      : null;

  return (
    <div className="flex min-h-full min-w-0 flex-col gap-4 md:gap-5">
      <Breadcrumb name={group.name} />

      {isSuspended ? (
        <GroupBanner
          tone="warning"
          icon="alert"
          title={t('detail.suspendedTitle')}
          body={t('detail.suspendedBody')}
        />
      ) : null}
      {!isMember && group.myInvitationId ? (
        <GroupBanner
          tone="brand"
          icon="mail"
          title={
            group.owner
              ? t('detail.invitedBanner', { name: group.owner.fullName })
              : t('detail.invitedBannerNoName')
          }
        />
      ) : null}

      <section className={cn(CARD, 'flex animate-enter flex-col gap-4 p-4 md:p-6')}>
        <div className="flex items-start gap-4">
          <GroupAvatar id={group.id} initials={group.initials} size={64} className="animate-pop" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h1 className="text-h3 font-semibold break-words text-fg md:text-h2">{group.name}</h1>
            <p className="text-body-sm text-fg-secondary">
              {[
                group.exam?.name ?? t('card.noExam'),
                t(`visibility.${group.visibility}`),
                t('detail.created', { date: created }),
              ].join(' · ')}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <Pill tone="neutral">
                {t('card.members', { count: group.memberCount, limit: group.memberLimit })}
              </Pill>
              {group.myRole ? <RoleBadge role={group.myRole} /> : null}
              {group.isFull ? <Pill tone="neutral">{t('card.full')}</Pill> : null}
              {isSuspended ? (
                <Pill tone="neutral" className="bg-warning-bg text-warning-fg">
                  {t('card.suspended')}
                </Pill>
              ) : null}
            </div>
          </div>
          {menu.length > 0 ? (
            <ActionMenu
              label={t('detail.more')}
              title={group.name}
              items={menu}
              onSelect={onMenu}
              triggerClassName="size-11 shrink-0 rounded-full md:size-9 md:rounded-lg md:border md:border-line-strong md:bg-surface md:hover:bg-subtle"
            />
          ) : null}
        </div>

        <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
          {chatHref ? (
            <Link href={chatHref} className={cn(buttonVariants({ size: 'md' }), 'h-12 md:h-10')}>
              <ShellIcon name="message" size={18} />
              {t('detail.openChat')}
            </Link>
          ) : null}
          {group.can.invite ? (
            <Button
              {...inviteIntent}
              variant={chatHref ? 'secondary' : 'primary'}
              size="md"
              onClick={actions.onInvite}
              className="h-12 md:h-10"
            >
              <ShellIcon name="plus" size={18} />
              {t('detail.invite')}
            </Button>
          ) : null}
          {group.can.edit ? (
            <Button variant="secondary" size="md" onClick={actions.onEdit} className="h-12 md:h-10">
              <ShellIcon name="pencil" size={18} />
              {t('detail.edit')}
            </Button>
          ) : null}
          {group.can.join ? (
            <Button
              size="md"
              onClick={actions.onJoin}
              isLoading={actions.isJoining}
              loadingLabel={t('detail.joining')}
              className="h-12 md:h-10"
            >
              <ShellIcon name="plus" size={18} />
              {t('detail.join')}
            </Button>
          ) : null}
          {!isMember && group.myInvitationId ? (
            <>
              <Button
                size="md"
                onClick={actions.onAccept}
                isLoading={actions.isJoining}
                disabled={actions.isDeclining}
                loadingLabel={t('detail.joining')}
                className="h-12 md:h-10"
              >
                {t('detail.accept')}
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={actions.onDecline}
                disabled={actions.isJoining || actions.isDeclining}
                className="h-12 md:h-10"
              >
                {t('detail.decline')}
              </Button>
            </>
          ) : null}
        </div>
        {visitorNote ? <p className="text-body-sm text-fg-secondary">{visitorNote}</p> : null}
      </section>

      <div className="grid items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4 max-lg:order-2 md:gap-5">
          {isMember ? (
            <MembersSection group={group} onAction={actions.onMemberAction} />
          ) : (
            <section
              className={cn(
                CARD,
                'flex animate-enter flex-col items-center gap-2 px-5 py-8 text-center',
              )}
            >
              <span
                aria-hidden
                className="grid size-12 place-items-center rounded-full bg-brand-soft text-icon-brand"
              >
                <ShellIcon name="groups" size={24} />
              </span>
              <p className="text-body-md font-medium text-fg">
                {t('detail.memberCountOnly', { count: group.memberCount })}
              </p>
              <p className="max-w-[360px] text-body-sm text-fg-secondary">
                {t('detail.nonMemberNote')}
              </p>
            </section>
          )}
          <PendingSection
            group={group}
            cancellingId={actions.cancellingId}
            onCancel={actions.onCancelInvitation}
          />
        </div>
        <div className="max-lg:order-1">
          <AboutSection group={group} />
        </div>
      </div>
      {actions.dialogs}
    </div>
  );
}
