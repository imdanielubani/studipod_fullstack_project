'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';

import { DELETION_GRACE_DAYS, UPCOMING_SESSIONS } from '../../lib/sample-settings';
import { settingsHref } from '../../lib/sections';
import { DeleteAccountDialog } from '../dialogs/delete-account-dialog';
import { Note, SettingsCard } from '../settings-ui';

const POINTS = ['search', 'sessions', 'messages', 'notes'] as const;

function Alternative({
  icon,
  title,
  body,
  href,
  action,
}: {
  icon: ShellIconName;
  title: string;
  body: string;
  href: Route;
  action: string;
}) {
  return (
    <li className="flex items-center gap-3 border-line py-3 not-first:border-t">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong">
        <ShellIcon name={icon} size={18} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-fg">{title}</p>
        <p className="text-body-sm text-fg-secondary">{body}</p>
      </div>
      <Link
        href={href}
        className="shrink-0 rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {action}
      </Link>
    </li>
  );
}

/**
 * Delete account (design "Settings — delete account"): what deleting does, the 30-day grace
 * period, gentler options first, then Delete my account. Confirming signs the candidate out
 * to the "scheduled for deletion" page.
 */
export function DeleteAccount() {
  const t = useTranslations('Settings.Delete');
  const router = useRouter();
  const titleId = useId();
  const beforeTitleId = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId} tone="danger">
        <ul className="flex flex-col gap-2.5">
          {POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-body-md text-fg">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-danger" />
              {t(`points.${point}`, { count: UPCOMING_SESSIONS, days: DELETION_GRACE_DAYS })}
            </li>
          ))}
        </ul>
        <Note tone="warning" icon="clock">
          {t('grace', { days: DELETION_GRACE_DAYS })}
        </Note>
      </SettingsCard>

      <SettingsCard title={t('beforeTitle')} titleId={beforeTitleId}>
        <ul aria-labelledby={beforeTitleId} className="-my-1 flex flex-col">
          <Alternative
            icon="folder"
            title={t('downloadTitle')}
            body={t('downloadBody')}
            href={settingsHref('data')}
            action={t('download')}
          />
          <Alternative
            icon="search-user"
            title={t('hideTitle')}
            body={t('hideBody')}
            href={settingsHref('privacy')}
            action={t('privacy')}
          />
        </ul>
      </SettingsCard>

      <div className="flex justify-end max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:bg-canvas max-md:px-4 max-md:pt-3 max-md:pb-[max(16px,env(safe-area-inset-bottom))]">
        <Button
          variant="danger"
          size="md"
          onClick={() => setIsOpen(true)}
          aria-haspopup="dialog"
          className="gap-1.5 max-md:h-12 max-md:w-full"
        >
          <ShellIcon name="trash" size={16} />
          {t('submit')}
        </Button>
      </div>

      <DeleteAccountDialog
        open={isOpen}
        onCancel={() => setIsOpen(false)}
        onDeleted={() => {
          setIsOpen(false);
          router.replace(ROUTES.accountDeletionScheduled);
        }}
      />
    </div>
  );
}
