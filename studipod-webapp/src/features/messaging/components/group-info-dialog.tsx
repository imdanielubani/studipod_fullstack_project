'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Avatar } from '@/features/app-shell/components/avatar';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { cn } from '@/lib/utilities/cn';

import { personOf, type Conversation } from '../lib/sample-messages';
import { OVERLINE, nameOf } from './thread-items';

type GroupInfoDialogProps = {
  conversation: Conversation | null;
  onClose: () => void;
  onToggleMute: (isMuted: boolean) => void;
  onLeave: () => void;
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
  const members = conversation.group?.memberIds.slice(0, 3) ?? [];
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
 * Leave, Report or the group's page. Centred on every screen.
 */
export function GroupInfoDialog({
  conversation,
  onClose,
  onToggleMute,
  onLeave,
  onReport,
  onClosed,
}: GroupInfoDialogProps) {
  const titleId = useId();
  const [shown, setShown] = useState(conversation);
  if (conversation && conversation !== shown) setShown(conversation);
  return (
    <Dialog
      open={conversation !== null}
      labelledBy={titleId}
      onDismiss={onClose}
      onClosed={onClosed}
      className="md:max-h-[calc(100dvh-48px)] md:w-[520px] md:overflow-y-auto"
    >
      {shown?.group ? (
        <GroupInfo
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

type GroupInfoProps = Omit<GroupInfoDialogProps, 'conversation' | 'onClosed'> & {
  conversation: Conversation;
  titleId: string;
};

function GroupInfo({
  conversation,
  titleId,
  onClose,
  onToggleMute,
  onLeave,
  onReport,
}: GroupInfoProps) {
  const t = useTranslations('Messages.groupInfo');
  const tm = useTranslations('Messages');
  const data = useShellData();
  const personal = useSettingsStore((state) => state.personal);
  const group = conversation.group;
  if (!group) return null;
  const count = group.memberIds.length + 1;
  const myName = data.user?.name || `${personal.firstName} ${personal.lastName}`.trim();
  const myInitials =
    data.user?.initials ?? `${personal.firstName.charAt(0)}${personal.lastName.charAt(0)}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-3">
          <GroupAvatars conversation={conversation} size={40} />
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {group.name}
            </h2>
            <p className="text-body-sm text-fg-secondary">
              {t('meta', { count, name: nameOf(group.createdBy) })}
            </p>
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
      <p className="text-body-md text-fg">{group.about}</p>

      <section className="flex flex-col gap-2">
        <h3 className={cn(OVERLINE, 'text-fg-tertiary')}>{t('members')}</h3>
        <ul className="flex enter-stagger flex-col gap-1">
          {group.memberIds.map((id) => {
            const person = personOf(id);
            return (
              <li key={id} className="flex min-h-11 items-center gap-3">
                <Avatar initials={person.initials} tone={person.tone} size={32} />
                <span className="min-w-0 flex-1 truncate text-body-md text-fg">{person.name}</span>
                {id === group.moderatorId ? (
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-info-fg">
                    {t('moderator')}
                  </span>
                ) : null}
              </li>
            );
          })}
          <li className="flex min-h-11 items-center gap-3">
            <Avatar initials={myInitials} tone="brand" size={32} />
            <span className="min-w-0 flex-1 truncate text-body-md text-fg">{myName}</span>
            <span className="rounded-full bg-subtle px-2 py-0.5 text-caption font-medium text-fg-secondary">
              {t('you')}
            </span>
          </li>
        </ul>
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
          className="min-h-11 cursor-pointer self-center rounded-sm text-body-md font-medium text-danger-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none md:mr-auto md:min-h-0 md:self-auto"
        >
          {t('leave')}
        </button>
        <Button variant="secondary" size="md" onClick={onReport} className="max-md:h-12">
          {t('report')}
        </Button>
        <Link
          href={SHELL_ROUTES.groups}
          className={cn(buttonVariants({ size: 'md' }), 'max-md:h-12')}
        >
          {t('view')}
        </Link>
      </div>
    </div>
  );
}
