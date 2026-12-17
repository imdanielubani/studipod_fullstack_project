'use client';

import { useTranslations } from 'next-intl';

import { notify } from '@/components/ui/toast';
import type { AvatarTone } from '@/features/app-shell/components/avatar';
import { Pill } from '@/features/matching/components/partner-bits';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { cn } from '@/lib/utilities/cn';

import type { GroupRole } from '../api';
import { problemKey, problemValues } from '../lib/group-problems';

/** White bordered card that most of Groups sits on. */
export const CARD = 'rounded-2xl border border-line bg-surface';

const TILES: Record<AvatarTone, string> = {
  blue: 'bg-[#3b82f6]',
  rose: 'bg-[#f43f5e]',
  green: 'bg-[#16a34a]',
  brand: 'bg-action-primary',
  amber: 'bg-[#d97706]',
};

const SIZES = {
  40: 'size-10 rounded-[10px] text-body-md',
  48: 'size-12 rounded-xl text-body-md',
  64: 'size-16 rounded-2xl text-h4',
} as const;

/** A group's initials on a rounded square (people are round), coloured by its id. */
export function GroupAvatar({
  id,
  initials,
  size,
  className,
}: {
  id: string;
  initials: string;
  size: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center font-semibold text-on-brand select-none',
        SIZES[size],
        TILES[toneFor(id)],
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** "Admin" and "Moderator" in blue, "Member" in grey. */
export function RoleBadge({ role }: { role: GroupRole }) {
  const t = useTranslations('Groups.roles');
  return <Pill tone={role === 'member' ? 'neutral' : 'brand'}>{t(role)}</Pill>;
}

/** Toasts for Groups: a success, or why a change didn't go through. */
export function useGroupToasts() {
  const t = useTranslations('Groups');
  return {
    success: (id: string, title: string, description: string) =>
      notify.success({ id: `groups-${id}`, title, description, dismissLabel: t('toastDismiss') }),
    failed: (id: string, error: unknown) =>
      notify.error({
        id: `groups-${id}`,
        title: t('toasts.failedTitle'),
        description: t(`problems.${problemKey(error)}` as 'problems.other', problemValues(error)),
        dismissLabel: t('toastDismiss'),
      }),
  };
}
