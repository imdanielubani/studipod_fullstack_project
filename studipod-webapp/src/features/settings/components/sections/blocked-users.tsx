'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import {
  firstNameOf,
  formatDay,
  parseDay,
  type BlockedUser,
  type SettingsPreview,
} from '../../lib/sample-settings';
import { useSettingsStore } from '../../lib/settings-store';
import { ConfirmPopup, useLastValue } from '../dialogs/popup';
import { SettingsCard, useSettingsToast } from '../settings-ui';

/**
 * Blocked users (design "Settings — blocked users"): everyone you've blocked, with Unblock.
 * Blocked people aren't told, and unblocking never removes a report.
 */
export function BlockedUsers({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Blocked');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const titleId = useId();
  const stored = useSettingsStore((state) => state.blocked);
  const update = useSettingsStore((state) => state.update);
  const [toUnblock, setToUnblock] = useState<BlockedUser | null>(null);
  const shown = useLastValue(toUnblock);
  const blocked = preview === 'empty' ? [] : stored;
  const first = shown ? firstNameOf(shown.name) : '';

  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      {blocked.length === 0 ? (
        <div className="flex animate-enter flex-col items-center gap-2 rounded-xl bg-canvas px-4 py-8 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-subtle text-icon">
            <ShellIcon name="check-circle" size={22} />
          </span>
          <p className="text-body-md font-semibold text-fg">{t('emptyTitle')}</p>
          <p className="max-w-[340px] text-body-sm text-fg-secondary">{t('emptyBody')}</p>
        </div>
      ) : (
        <ul aria-labelledby={titleId} className="-my-1 flex enter-stagger flex-col">
          {blocked.map((user) => (
            <li
              key={user.id}
              className="flex items-center gap-3 border-line py-3 not-first:border-t"
            >
              <Avatar initials={user.initials} tone={user.tone} size={40} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="truncate text-body-md font-medium text-fg">{user.name}</p>
                <p className="text-body-sm text-fg-secondary">
                  {t('blockedOn', {
                    date: formatDay(parseDay(user.blockedOn), { withWeekday: false }),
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
      )}

      <ConfirmPopup
        open={toUnblock !== null}
        title={t('Unblock.title', { name: shown?.name ?? '' })}
        description={
          <>
            {t('Unblock.body', { first })}
            {shown?.source === 'report' ? ` ${t('Unblock.reportKept')}` : null}
          </>
        }
        cancelLabel={tc('cancel')}
        confirmLabel={t('Unblock.submit')}
        onCancel={() => setToUnblock(null)}
        onConfirm={() => {
          const user = toUnblock;
          setToUnblock(null);
          if (!user) return;
          update(
            'blocked',
            stored.filter((entry) => entry.id !== user.id),
          );
          toast(
            'settings-unblock',
            t('Unblock.doneTitle', { name: user.name }),
            t('Unblock.doneBody', { first: firstNameOf(user.name) }),
          );
        }}
      />
    </SettingsCard>
  );
}
