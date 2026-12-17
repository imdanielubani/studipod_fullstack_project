'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import type { BlockedUser } from '@/features/matching/api/contract';
import { useBlockedUsers, useUnblockUser } from '@/features/matching/hooks/use-partners';
import { toneFor } from '@/features/matching/lib/discover-filters';

import { firstNameOf, formatDay, type SettingsPreview } from '../../lib/sample-settings';
import { ConfirmPopup, useLastValue } from '../dialogs/popup';
import { SettingsCard, useSettingsToast } from '../settings-ui';

/**
 * Blocked users (design "Settings — blocked users"): everyone you've blocked, with Unblock.
 * Blocked people aren't told; the StudiPod team is let know (Moderation). Unblocking never
 * removes a report or that note.
 */
type BlockedUsersProps = {
  preview: SettingsPreview;
  /** People blocked in the Feed during this visit (Muted and blocked), listed first. */
  feedRows?: ReactNode;
  feedCount?: number;
};

export function BlockedUsers({ preview, feedRows, feedCount = 0 }: BlockedUsersProps) {
  const t = useTranslations('Settings.Blocked');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const titleId = useId();
  const query = useBlockedUsers();
  const unblock = useUnblockUser();
  const [toUnblock, setToUnblock] = useState<BlockedUser | null>(null);
  const shown = useLastValue(toUnblock);
  const isEmptyPreview = preview === 'empty';
  const blocked = isEmptyPreview ? [] : (query.data ?? []);
  const first = shown ? firstNameOf(shown.name) : '';

  const content = (() => {
    if (!isEmptyPreview && query.isError) {
      return (
        <div
          role="alert"
          className="flex animate-enter flex-col items-center gap-3 rounded-xl bg-canvas px-4 py-8 text-center"
        >
          <p className="text-body-md font-semibold text-fg">{t('errorTitle')}</p>
          <p className="max-w-[340px] text-body-sm text-fg-secondary">{t('errorBody')}</p>
          <Button
            variant="secondary"
            size="md"
            onClick={() => void query.refetch()}
            isLoading={query.isFetching}
            loadingLabel={t('retrying')}
          >
            <ShellIcon name="refresh" size={16} />
            {tc('retry')}
          </Button>
        </div>
      );
    }
    if (!isEmptyPreview && query.isPending) {
      return (
        <div role="status" aria-busy="true" className="flex flex-col">
          <span className="sr-only">{t('loading')}</span>
          {[0, 1].map((index) => (
            <div key={index} className="flex items-center gap-3 py-3">
              <Bone className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Bone className="h-3.5 w-32" />
                <Bone className="h-2.5 w-48" />
              </div>
            </div>
          ))}
        </div>
      );
    }
    if (blocked.length === 0 && feedCount === 0) {
      return (
        <div className="flex animate-enter flex-col items-center gap-2 rounded-xl bg-canvas px-4 py-8 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-subtle text-icon">
            <ShellIcon name="check-circle" size={22} />
          </span>
          <p className="text-body-md font-semibold text-fg">{t('emptyTitle')}</p>
          <p className="max-w-[340px] text-body-sm text-fg-secondary">{t('emptyBody')}</p>
        </div>
      );
    }
    return (
      <ul aria-labelledby={titleId} className="-my-1 flex enter-stagger flex-col">
        {feedRows}
        {blocked.map((user) => (
          <li
            key={user.userId}
            className="flex items-center gap-3 border-line py-3 not-first:border-t"
          >
            <Avatar
              initials={user.initials}
              tone={toneFor(user.userId)}
              photoUrl={user.photoUrl}
              size={40}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="truncate text-body-md font-medium text-fg">{user.name}</p>
              <p className="text-body-sm text-fg-secondary">
                {t('blockedOn', {
                  date: formatDay(new Date(user.blockedAt), { withWeekday: false }),
                  source: t(`sources.${user.source}`),
                })}
              </p>
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setToUnblock(user)}
              aria-label={t('unblockLabel', { name: user.name })}
              aria-haspopup="dialog"
            >
              {t('unblock')}
            </Button>
          </li>
        ))}
      </ul>
    );
  })();

  // While the list loads (or can't), people blocked in the Feed are still listed above it.
  const isListShown = isEmptyPreview || (!query.isError && !query.isPending);
  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      {feedCount > 0 && !isListShown ? (
        <ul aria-labelledby={titleId} className="-my-1 flex flex-col">
          {feedRows}
        </ul>
      ) : null}
      {content}

      <ConfirmPopup
        open={toUnblock !== null}
        title={t('Unblock.title', { name: shown?.name ?? '' })}
        description={`${t('Unblock.body', { first })} ${t('Unblock.reportKept')}`}
        cancelLabel={tc('cancel')}
        confirmLabel={t('Unblock.submit')}
        onCancel={() => setToUnblock(null)}
        onConfirm={() => {
          const user = toUnblock;
          setToUnblock(null);
          if (!user) return;
          unblock.mutate(user.userId, {
            onSuccess: () =>
              toast(
                'settings-unblock',
                t('Unblock.doneTitle', { name: user.name }),
                t('Unblock.doneBody', { first: firstNameOf(user.name) }),
              ),
            onError: () =>
              notify.error({
                id: 'settings-unblock',
                title: t('Unblock.failedTitle', { name: user.name }),
                description: t('Unblock.failedBody'),
                dismissLabel: tc('dismiss'),
              }),
          });
        }}
      />
    </SettingsCard>
  );
}
