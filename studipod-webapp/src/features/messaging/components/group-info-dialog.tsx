'use client';

import type { Route } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { Switch } from '@/components/ui/switch';
import { Avatar, type AvatarTone } from '@/features/app-shell/components/avatar';
import { Bone } from '@/features/app-shell/components/page-states';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import { GROUP_RULES } from '@/features/groups/api/contract';
import { useGroup, useLeaveGroup } from '@/features/groups/hooks/use-groups';
import { mustTransferBeforeLeaving } from '@/features/groups/lib/group-abilities';
import { useGroupToasts } from '@/features/groups/components/group-bits';
import { groupProblemOf } from '@/features/groups/lib/group-problems';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { cn } from '@/lib/utilities/cn';

import { memberCountOf, personOf, type Conversation } from '../lib/sample-messages';
import { OVERLINE, nameOf } from './thread-items';

type GroupInfoDialogProps = {
  conversation: Conversation | null;
  onClose: () => void;
  onToggleMute: (isMuted: boolean) => void;
  /** Sample: Leave group. Live groups leave through the Groups API (see LiveGroupInfo). */
  onLeave: () => void;
  /** Live: the candidate left the group. */
  onLeft?: () => void;
  onReport: () => void;
  onClosed?: () => void;
};

/** Three overlapping avatars: the group's first members. */
export function GroupAvatars({
  conversation,
  size,
}: {
  conversation: Conversation;
  size: 28 | 40;
}) {
  const group = conversation.group;
  const members = group?.memberIds.slice(0, 3) ?? [];
  // Live group chats before their members load: the group's initials.
  if (members.length === 0 && group) {
    return (
      <Avatar initials={group.initials} tone={group.tone} size={size} className="rounded-xl" />
    );
  }
  return (
    <span aria-hidden className={cn('flex shrink-0', size === 40 ? '-space-x-3' : '-space-x-2')}>
      {members.map((id) => (
        <Avatar
          key={id}
          initials={personOf(id).initials}
          tone={personOf(id).tone}
          size={size}
          className="ring-2 ring-surface"
        />
      ))}
    </span>
  );
}

/**
 * Group info (design "group info (popup)", 520px): who's in it, what it's for, Mute, and
 * Leave, Report or the group's page. Centred on every screen. Live group chats show the
 * group from the Groups API (members and their roles), and have no Report group.
 */
export function GroupInfoDialog({
  conversation,
  onClose,
  onToggleMute,
  onLeave,
  onLeft,
  onReport,
  onClosed,
}: GroupInfoDialogProps) {
  const titleId = useId();
  const [shown, setShown] = useState(conversation);
  if (conversation && conversation !== shown) setShown(conversation);
  const groupId = shown?.group?.groupId;
  return (
    <Dialog
      open={conversation !== null}
      labelledBy={titleId}
      onDismiss={onClose}
      onClosed={onClosed}
      className="md:max-h-[calc(100dvh-48px)] md:w-[520px] md:overflow-y-auto"
    >
      {shown?.group && groupId ? (
        <LiveGroupInfo
          groupId={groupId}
          conversation={shown}
          titleId={titleId}
          onClose={onClose}
          onToggleMute={onToggleMute}
          onLeft={onLeft ?? onClose}
        />
      ) : shown?.group ? (
        <SampleGroupInfo
          conversation={shown}
          titleId={titleId}
          onClose={onClose}
          onToggleMute={onToggleMute}
          onLeave={onLeave}
          onReport={onReport}
        />
      ) : null}
    </Dialog>
  );
}

function SampleGroupInfo({
  conversation,
  titleId,
  onClose,
  onToggleMute,
  onLeave,
  onReport,
}: {
  conversation: Conversation;
  titleId: string;
  onClose: () => void;
  onToggleMute: (isMuted: boolean) => void;
  onLeave: () => void;
  onReport: () => void;
}) {
  const t = useTranslations('Messages.groupInfo');
  const data = useShellData();
  const personal = useSettingsStore((state) => state.personal);
  const group = conversation.group;
  if (!group) return null;
  const myName = data.user?.name || `${personal.firstName} ${personal.lastName}`.trim();
  const myInitials =
    data.user?.initials ?? `${personal.firstName.charAt(0)}${personal.lastName.charAt(0)}`;
  const members: InfoMember[] = [
    ...group.memberIds.map((id) => {
      const person = personOf(id);
      return {
        id,
        name: person.name,
        initials: person.initials,
        tone: person.tone,
        badge: id === group.moderatorId ? t('moderator') : null,
      };
    }),
    {
      id: 'me',
      name: myName,
      initials: myInitials,
      tone: 'brand' as const,
      badge: null,
      isMe: true,
    },
  ];
  return (
    <GroupInfoLayout
      conversation={conversation}
      titleId={titleId}
      meta={t('meta', { count: memberCountOf(group), name: nameOf(group.createdBy) })}
      about={group.about}
      members={members}
      viewHref={SHELL_ROUTES.groups}
      onClose={onClose}
      onToggleMute={onToggleMute}
      onLeave={onLeave}
      onReport={onReport}
    />
  );
}

/** A live group chat's info: the group and its members from the Groups API. */
function LiveGroupInfo({
  groupId,
  conversation,
  titleId,
  onClose,
  onToggleMute,
  onLeft,
}: {
  groupId: string;
  conversation: Conversation;
  titleId: string;
  onClose: () => void;
  onToggleMute: (isMuted: boolean) => void;
  onLeft: () => void;
}) {
  const t = useTranslations('Messages.groupInfo');
  const tg = useTranslations('Groups');
  const query = useGroup(groupId);
  const leave = useLeaveGroup();
  const toasts = useGroupToasts();
  const detail = query.data;
  const group = conversation.group;
  if (!group) return null;
  const viewHref = `${SHELL_ROUTES.groups}/${encodeURIComponent(groupId)}` as Route;

  const explainTransfer = () =>
    notify.info({
      id: 'groups-must-transfer',
      title: tg('confirm.ownerMustTransferTitle'),
      description: tg('confirm.ownerMustTransferBody'),
      dismissLabel: tg('toastDismiss'),
    });
  const onLeave = () => {
    if (detail && mustTransferBeforeLeaving(detail)) {
      explainTransfer();
      return;
    }
    leave.mutate(groupId, {
      onSuccess: onLeft,
      onError: (error) => {
        if (groupProblemOf(error) === 'ownerMustTransfer') {
          explainTransfer();
          return;
        }
        toasts.failed('left', error);
      },
    });
  };

  const members: InfoMember[] | null = detail
    ? detail.members.map((member) => ({
        id: member.id,
        name: member.fullName,
        initials: member.initials,
        tone: member.isMe ? ('brand' as const) : toneFor(member.id),
        badge: member.role === 'member' ? null : tg(`roles.${member.role}`),
        isMe: member.isMe,
      }))
    : null;
  const count = detail?.memberCount ?? memberCountOf(group);
  const meta = [
    tg('card.members', { count, limit: detail?.memberLimit ?? GROUP_RULES.memberLimit }),
    ...(detail ? [tg(`visibility.${detail.visibility}`)] : []),
    ...(detail?.owner ? [t('ownedBy', { name: detail.owner.fullName })] : []),
  ].join(' · ');

  return (
    <GroupInfoLayout
      conversation={conversation}
      titleId={titleId}
      meta={meta}
      about={detail ? (detail.description ?? tg('detail.noAbout')) : null}
      members={members}
      isError={query.isError}
      viewHref={viewHref}
      isLeaving={leave.isPending}
      onClose={onClose}
      onToggleMute={onToggleMute}
      onLeave={onLeave}
    />
  );
}

type InfoMember = {
  id: string;
  name: string;
  initials: string;
  tone: AvatarTone;
  badge: string | null;
  isMe?: boolean;
};

function GroupInfoLayout({
  conversation,
  titleId,
  meta,
  about,
  members,
  isError = false,
  viewHref,
  isLeaving = false,
  onClose,
  onToggleMute,
  onLeave,
  onReport,
}: {
  conversation: Conversation;
  titleId: string;
  meta: string;
  /** Null while loading. */
  about: string | null;
  /** Null while loading. */
  members: readonly InfoMember[] | null;
  isError?: boolean;
  viewHref: Route;
  isLeaving?: boolean;
  onClose: () => void;
  onToggleMute: (isMuted: boolean) => void;
  onLeave: () => void;
  /** Sample only: there is no reporting a whole group. */
  onReport?: () => void;
}) {
  const t = useTranslations('Messages.groupInfo');
  const tm = useTranslations('Messages');
  const group = conversation.group;
  if (!group) return null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-3">
          <GroupAvatars conversation={conversation} size={40} />
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {group.name}
            </h2>
            <p className="text-body-sm text-fg-secondary">{meta}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={tm('close')}
          className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:shadow-focus focus-visible:outline-none"
        >
          <Image
            src="/icons/onboarding/x-20-tertiary.svg"
            alt=""
            width={20}
            height={20}
            unoptimized
          />
        </button>
      </div>
      {about === null ? (
        isError ? null : (
          <Bone className="h-10 w-full" />
        )
      ) : (
        <p className="text-body-md break-words whitespace-pre-line text-fg">{about}</p>
      )}

      <section className="flex flex-col gap-2">
        <h3 className={cn(OVERLINE, 'text-fg-tertiary')}>{t('members')}</h3>
        {members ? (
          <ul className="flex enter-stagger flex-col gap-1">
            {members.map((member) => (
              <li key={member.id} className="flex min-h-11 items-center gap-3">
                <Avatar initials={member.initials} tone={member.tone} size={32} />
                <span className="min-w-0 flex-1 truncate text-body-md text-fg">{member.name}</span>
                {member.isMe ? (
                  <span className="rounded-full bg-subtle px-2 py-0.5 text-caption font-medium text-fg-secondary">
                    {t('you')}
                  </span>
                ) : null}
                {member.badge ? (
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-info-fg">
                    {member.badge}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : isError ? (
          <p className="text-body-sm text-fg-secondary">{t('membersFailed')}</p>
        ) : (
          <div role="status" aria-label={t('loadingMembers')} className="flex flex-col gap-2">
            {[0, 1, 2].map((index) => (
              <Bone key={index} className="h-9 w-full" />
            ))}
          </div>
        )}
      </section>

      <div className="rounded-lg border border-line px-4 py-3">
        <Switch
          label={t('mute')}
          checked={conversation.isMuted}
          onChange={(checked) => onToggleMute(checked)}
        />
      </div>

      <div className="flex flex-col-reverse gap-3 md:flex-row md:items-center">
        <button
          type="button"
          onClick={onLeave}
          disabled={isLeaving}
          className="min-h-11 cursor-pointer self-center rounded-sm text-body-md font-medium text-danger-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-default disabled:opacity-60 md:mr-auto md:min-h-0 md:self-auto"
        >
          {isLeaving ? t('leaving') : t('leave')}
        </button>
        {onReport ? (
          <Button variant="secondary" size="md" onClick={onReport} className="max-md:h-12">
            {t('report')}
          </Button>
        ) : null}
        <Link href={viewHref} className={cn(buttonVariants({ size: 'md' }), 'max-md:h-12')}>
          {t('view')}
        </Link>
      </div>
    </div>
  );
}
