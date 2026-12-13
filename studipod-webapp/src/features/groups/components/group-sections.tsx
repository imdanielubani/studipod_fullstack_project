'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { ActionMenu, type ActionMenuItem } from '@/features/messaging/components/action-menu';
import { Pill } from '@/features/matching/components/partner-bits';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { cn } from '@/lib/utilities/cn';

import type { GroupDetail, GroupMember, PendingInvitation } from '../api';
import { memberActions, type MemberAction } from '../lib/group-abilities';
import { CARD, RoleBadge } from './group-bits';

const ACTION_ICONS: Record<MemberAction, ShellIconName> = {
  makeModerator: 'user',
  removeModerator: 'user',
  makeOwner: 'sparkle',
  removeMember: 'x',
};

/** About: what it's for, the exam, who can join and, for visitors, who runs it. */
export function AboutSection({ group }: { group: GroupDetail }) {
  const t = useTranslations('Groups');
  const titleId = useId();
  const rows: { label: string; value: string }[] = [
    { label: t('detail.exam'), value: group.exam?.name ?? t('card.noExam') },
    { label: t('detail.visibilityLabel'), value: t(`visibility.${group.visibility}`) },
    {
      label: t('detail.members'),
      value: t('detail.membersCount', { count: group.memberCount, limit: group.memberLimit }),
    },
  ];
  return (
    <section aria-labelledby={titleId} className={cn(CARD, 'flex flex-col gap-4 p-4 md:p-5')}>
      <h2 id={titleId} className="text-body-lg font-semibold text-fg">
        {t('detail.about')}
      </h2>
      <p
        className={cn(
          'text-body-md break-words whitespace-pre-line',
          group.description ? 'text-fg' : 'text-fg-tertiary',
        )}
      >
        {group.description ?? t('detail.noAbout')}
      </p>
      <dl className="flex flex-col divide-y divide-line border-t border-line">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-body-sm text-fg-secondary">{row.label}</dt>
            <dd className="text-right text-body-sm font-medium text-fg">{row.value}</dd>
          </div>
        ))}
      </dl>
      {group.owner && !group.myRole ? (
        <div className="flex items-center gap-3">
          <Avatar
            initials={group.owner.initials}
            tone={toneFor(group.owner.id)}
            photoUrl={group.owner.avatarUrl}
            size={32}
          />
          <p className="text-body-sm text-fg-secondary">
            {t('detail.ownedBy', { name: group.owner.fullName })}
          </p>
        </div>
      ) : null}
    </section>
  );
}

/** Members: owner, moderators, then members, with You and, where allowed, a ⋯ per person. */
export function MembersSection({
  group,
  onAction,
}: {
  group: GroupDetail;
  onAction: (member: GroupMember, action: MemberAction) => void;
}) {
  const t = useTranslations('Groups');
  const titleId = useId();
  const labels: Record<MemberAction, string> = {
    makeModerator: t('detail.makeModerator'),
    removeModerator: t('detail.removeModerator'),
    makeOwner: t('detail.makeOwner'),
    removeMember: t('detail.removeMember'),
  };
  return (
    <section aria-labelledby={titleId} className={cn(CARD, 'flex flex-col gap-2 p-4 md:p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="text-body-lg font-semibold text-fg">
          {t('detail.members')}
        </h2>
        <span className="text-caption text-fg-tertiary">
          {t('detail.membersCount', { count: group.memberCount, limit: group.memberLimit })}
        </span>
      </div>
      <ul className="flex enter-stagger flex-col divide-y divide-line">
        {group.members.map((member) => {
          const actions = memberActions(group, member);
          const items: ActionMenuItem<MemberAction>[] = actions.map((action) => ({
            id: action,
            label: labels[action],
            icon: ACTION_ICONS[action],
            ...(action === 'removeMember'
              ? { isDanger: true, dividerBefore: actions.length > 1 }
              : {}),
          }));
          return (
            <li
              key={member.id}
              data-member={member.id}
              className="flex min-h-14 items-center gap-3 py-2"
            >
              <Avatar
                initials={member.initials}
                tone={member.isMe ? 'brand' : toneFor(member.id)}
                photoUrl={member.avatarUrl}
                size={36}
              />
              <span className="min-w-0 flex-1 truncate text-body-md text-fg">
                {member.fullName}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {member.isMe ? <Pill tone="neutral">{t('detail.you')}</Pill> : null}
                {member.role !== 'member' ? <RoleBadge role={member.role} /> : null}
              </span>
              {items.length > 0 ? (
                <ActionMenu
                  label={t('detail.memberMenu', { name: member.fullName })}
                  title={member.fullName}
                  items={items}
                  onSelect={(action) => onAction(member, action)}
                  triggerClassName="size-11 shrink-0 rounded-full hover:bg-subtle md:size-8"
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Invitations waiting for an answer (owner and moderators), each with Cancel. */
export function PendingSection({
  group,
  cancellingId,
  onCancel,
}: {
  group: GroupDetail;
  cancellingId: string | null;
  onCancel: (invitation: PendingInvitation) => void;
}) {
  const t = useTranslations('Groups.detail');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const titleId = useId();
  if (group.pendingInvitations.length === 0) return null;
  return (
    <section
      aria-labelledby={titleId}
      className={cn(CARD, 'flex animate-enter flex-col gap-2 p-4 md:p-5')}
    >
      <h2 id={titleId} className="text-body-lg font-semibold text-fg">
        {t('pending')}
      </h2>
      <ul className="flex enter-stagger flex-col divide-y divide-line">
        {group.pendingInvitations.map((invitation) => (
          <li key={invitation.id} className="flex min-h-14 items-center gap-3 py-2">
            <Avatar
              initials={invitation.invitee.initials}
              tone={toneFor(invitation.invitee.id)}
              photoUrl={invitation.invitee.avatarUrl}
              size={36}
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-body-md text-fg">{invitation.invitee.fullName}</span>
              <span className="truncate text-caption text-fg-tertiary">
                {t('pendingBy', {
                  name: invitation.invitedBy?.fullName ?? '',
                  when: format.relativeTime(new Date(invitation.createdAt), now),
                })}
              </span>
            </span>
            {group.can.invite ? (
              <Button
                variant="secondary"
                size="sm"
                aria-label={t('cancelInvitationLabel', { name: invitation.invitee.fullName })}
                isLoading={cancellingId === invitation.id}
                onClick={() => onCancel(invitation)}
                className="h-10 md:h-8"
              >
                {t('cancelInvitation')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Banners over the page: suspended by StudiPod, or an invitation waiting. */
export function GroupBanner({
  tone,
  icon,
  title,
  body,
}: {
  tone: 'warning' | 'brand';
  icon: ShellIconName;
  title: string;
  body?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex animate-fade-in items-start gap-3 rounded-xl border px-4 py-3',
        tone === 'warning'
          ? 'border-warning-subtle bg-warning-bg text-warning-fg'
          : 'border-line-brand bg-brand-soft text-info-fg',
      )}
    >
      <ShellIcon name={icon} size={18} className="mt-0.5 shrink-0" />
      <p className="text-body-sm">
        <span className="font-medium">{title}</span>
        {body ? <span className="text-fg-secondary"> {body}</span> : null}
      </p>
    </div>
  );
}
