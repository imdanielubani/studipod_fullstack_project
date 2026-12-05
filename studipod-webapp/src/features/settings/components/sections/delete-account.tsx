'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';

import {
  DEACTIVATION_ANSWER_DAYS,
  DEACTIVATION_ERASE_DAYS,
  type DeactivationRequest,
} from '../../api';
import { useCancelDeactivation, useDeactivation } from '../../hooks/use-deactivation';
import { formatDay } from '../../lib/sample-settings';
import { settingsHref } from '../../lib/sections';
import { DeleteAccountDialog } from '../dialogs/delete-account-dialog';
import { Popup, PopupForm } from '../dialogs/popup';
import { Note, SettingsCard, SettingsSkeleton, useSettingsToast } from '../settings-ui';

const POINTS = ['answer', 'search', 'messages', 'notes'] as const;

const STICKY_ACTIONS =
  'flex justify-end max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:bg-canvas max-md:px-4 max-md:pt-3 max-md:pb-[max(16px,env(safe-area-inset-bottom))]';

const dayOf = (iso: string | undefined) =>
  iso ? formatDay(new Date(iso), { withYear: true, withWeekday: false }) : '';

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

function BeforeYouGo() {
  const t = useTranslations('Settings.Delete');
  const titleId = useId();
  return (
    <SettingsCard title={t('beforeTitle')} titleId={titleId}>
      <ul aria-labelledby={titleId} className="-my-1 flex flex-col">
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
  );
}

/** Cancel your request? The account stays open. Keep request is focused first. */
function CancelRequestPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Settings.Delete.Cancel');
  const toast = useSettingsToast();
  const cancel = useCancelDeactivation();
  const [hasFailed, setHasFailed] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setHasFailed(false);
  }

  return (
    <Popup
      open={open}
      title={t('title')}
      description={t('body')}
      onDismiss={cancel.isPending ? undefined : onClose}
      isAlert
    >
      <PopupForm
        onSubmit={() =>
          cancel.mutate(undefined, {
            onSuccess: () => {
              onClose();
              toast('deactivation-cancelled', t('doneTitle'), t('doneBody'));
            },
            onError: () => setHasFailed(true),
          })
        }
        onCancel={onClose}
        cancelLabel={t('keep')}
        submitLabel={t('confirm')}
        isSubmitting={cancel.isPending}
        isCancelFirst
      >
        {hasFailed ? (
          <div role="alert">
            <Note tone="warning" icon="alert">
              {t('failed')}
            </Note>
          </div>
        ) : null}
      </PopupForm>
    </Popup>
  );
}

/** Waiting for StudiPod: when it answers, what was asked, and Cancel request. */
function PendingRequest({ request }: { request: DeactivationRequest }) {
  const t = useTranslations('Settings.Delete');
  const titleId = useId();
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <>
      <SettingsCard
        title={t('pendingTitle')}
        subtitle={t('pendingSubtitle', { date: dayOf(request.requestedAt) })}
        titleId={titleId}
      >
        <Note tone="brand" icon="clock">
          {t('pendingNote', { date: dayOf(request.answerBy) })}
        </Note>
        <dl className="flex flex-col gap-3 text-body-sm">
          {request.reason ? (
            <div className="flex justify-between gap-4">
              <dt className="text-fg-secondary">{t('pendingReason')}</dt>
              <dd className="text-right font-medium text-fg">{t(`reasons.${request.reason}`)}</dd>
            </div>
          ) : null}
          {request.details ? (
            <div className="flex flex-col gap-1">
              <dt className="text-fg-secondary">{t('pendingDetails')}</dt>
              <dd className="break-words whitespace-pre-line text-fg">{request.details}</dd>
            </div>
          ) : null}
        </dl>
      </SettingsCard>
      <BeforeYouGo />
      <div className={STICKY_ACTIONS}>
        <Button
          variant="secondary"
          size="md"
          onClick={() => setIsConfirming(true)}
          aria-haspopup="dialog"
          className="max-md:h-12 max-md:w-full"
        >
          {t('cancel')}
        </Button>
      </div>
      <CancelRequestPopup open={isConfirming} onClose={() => setIsConfirming(false)} />
    </>
  );
}

/** What asking does, gentler options first, then Ask to delete my account. */
function AskToDelete({ request }: { request: DeactivationRequest }) {
  const t = useTranslations('Settings.Delete');
  const toast = useSettingsToast();
  const titleId = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {request.status === 'declined' ? (
        <div role="status">
          <Note tone="warning" icon="alert" title={t('declinedTitle')}>
            {t('declinedBody', { message: request.declineMessage ?? '' })}
          </Note>
        </div>
      ) : null}
      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId} tone="danger">
        <ul className="flex flex-col gap-2.5">
          {POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-body-md text-fg">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-danger" />
              {t(`points.${point}`, {
                days: point === 'answer' ? DEACTIVATION_ANSWER_DAYS : DEACTIVATION_ERASE_DAYS,
              })}
            </li>
          ))}
        </ul>
        <Note tone="warning" icon="clock">
          {t('grace', { days: DEACTIVATION_ERASE_DAYS })}
        </Note>
      </SettingsCard>
      <BeforeYouGo />
      <div className={STICKY_ACTIONS}>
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
        needsPassword={request.needsPassword}
        onCancel={() => setIsOpen(false)}
        onSent={(sent) => {
          setIsOpen(false);
          toast(
            'deactivation-sent',
            t('Dialog.sentTitle'),
            t('Dialog.sentBody', { date: dayOf(sent.answerBy) }),
          );
        }}
      />
    </>
  );
}

/** Couldn't load the request: Try again. */
function LoadError({ onRetry, isRetrying }: { onRetry: () => void; isRetrying: boolean }) {
  const t = useTranslations('Settings.Delete');
  const tc = useTranslations('Settings.Common');
  return (
    <div
      role="alert"
      className="flex animate-enter flex-col gap-3 rounded-xl border border-danger-subtle bg-danger-bg px-4 py-3 sm:flex-row sm:items-center"
    >
      <ShellIcon name="alert" size={20} className="shrink-0 text-icon-danger max-sm:hidden" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-danger-fg">{t('loadErrorTitle')}</p>
        <p className="text-body-sm text-fg">{t('loadErrorBody')}</p>
      </div>
      <Button size="md" onClick={onRetry} isLoading={isRetrying} className="gap-1.5">
        {isRetrying ? null : <ShellIcon name="refresh" size={16} />}
        {tc('retry')}
      </Button>
    </div>
  );
}

/**
 * Delete account: candidates ask StudiPod to close the account, and StudiPod answers within
 * 30 days. A waiting request can be cancelled; a declined one shows StudiPod's answer.
 */
export function DeleteAccount() {
  const deactivation = useDeactivation();

  if (deactivation.isPending) return <SettingsSkeleton />;
  if (deactivation.isError) {
    return (
      <LoadError onRetry={() => void deactivation.refetch()} isRetrying={deactivation.isFetching} />
    );
  }

  const request = deactivation.data;
  return (
    <div key={request.status} className="flex animate-enter flex-col gap-4">
      {request.status === 'pending' ? (
        <PendingRequest request={request} />
      ) : (
        <AskToDelete request={request} />
      )}
    </div>
  );
}
