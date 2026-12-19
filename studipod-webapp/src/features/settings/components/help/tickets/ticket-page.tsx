'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { ConfirmDialog } from '@/features/groups/components/confirm-dialog';
import { cn } from '@/lib/utilities/cn';

import type { SupportTicketDetail } from '../../../api';
import { HELP_CONTACT } from '../../../lib/help-articles';
import { PhoneTitle } from '../../settings-frame';
import { Note, SettingsSkeleton, useSettingsToast } from '../../settings-ui';
import { TicketStatus, useTicketDate, useTicketTime } from './ticket-parts';
import { TicketReply } from './ticket-reply';
import { TicketThread } from './ticket-thread';
import { useSupportTicket, type ReplyProblem, type ScreenshotProblem } from './use-support-ticket';

const REPLY_ERROR_KEYS = {
  locked: 'errors.locked',
  'rate-limited': 'errors.rateLimited',
  send: 'errors.send',
} as const satisfies Record<ReplyProblem, string>;

const SCREENSHOT_ERROR_KEYS = {
  size: 'errors.screenshotSize',
  type: 'errors.screenshotType',
  late: 'errors.screenshotLate',
  other: 'errors.screenshot',
} as const satisfies Record<ScreenshotProblem, string>;

/**
 * A support ticket (Help › Contact support › a ticket): its subject, number, category and
 * status, the conversation with support, and a reply box. A resolved or closed ticket says
 * until when a reply reopens it; after that it points to a new ticket. Close ticket asks
 * first. In-app notifications and reply emails open this page.
 */
export function TicketPage({ ticketId }: { ticketId: string }) {
  const t = useTranslations('Help.Tickets');
  const tc = useTranslations('Settings.Common');
  const { load, reply, close, retry } = useSupportTicket(ticketId);
  const title =
    load.status === 'ready' ? t('pageTitle', { number: load.ticket.number }) : t('metaTitle');

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PhoneTitle title={title} backHref={HELP_CONTACT} />
      <Link
        href={HELP_CONTACT}
        className="flex w-fit items-center gap-1.5 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none max-md:hidden"
      >
        <ShellIcon name="chev-left" size={16} />
        {t('back')}
      </Link>
      {load.status === 'loading' ? <SettingsSkeleton /> : null}
      {load.status === 'not-found' ? (
        <Note tone="neutral" icon="search" title={t('notFoundTitle')}>
          {t('notFoundBody')}
        </Note>
      ) : null}
      {load.status === 'error' ? (
        <div
          role="alert"
          className="flex animate-enter flex-col gap-3 rounded-xl border border-danger-subtle bg-danger-bg px-4 py-3 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-body-md font-medium text-danger-fg">{t('loadErrorTitle')}</p>
            <p className="text-body-sm text-fg">{t('loadErrorBody')}</p>
          </div>
          <Button size="md" onClick={retry} className="gap-1.5">
            <ShellIcon name="refresh" size={16} />
            {tc('retry')}
          </Button>
        </div>
      ) : null}
      {load.status === 'ready' ? (
        <TicketBody ticket={load.ticket} onReply={reply} onClose={close} />
      ) : null}
    </div>
  );
}

function TicketBody({
  ticket,
  onReply,
  onClose,
}: {
  ticket: SupportTicketDetail;
  onReply: ReturnType<typeof useSupportTicket>['reply'];
  onClose: () => Promise<boolean>;
}) {
  const t = useTranslations('Help.Tickets');
  const toast = useSettingsToast();
  const dateOf = useTicketDate();
  const [problem, setProblem] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const send = async (message: string, file: File | null) => {
    setProblem(null);
    const result = await onReply(message, file);
    if (!result.isSent) {
      setProblem(t(REPLY_ERROR_KEYS[result.problem]));
      return false;
    }
    if (result.screenshotProblem) setProblem(t(SCREENSHOT_ERROR_KEYS[result.screenshotProblem]));
    toast(
      'support-reply',
      result.wasReopened ? t('reopenedToast') : t('sentToast'),
      t('sentToastBody'),
    );
    return true;
  };

  const confirmClose = async () => {
    setIsClosing(true);
    setProblem(null);
    const isClosed = await onClose();
    setIsClosing(false);
    setIsConfirming(false);
    if (isClosed) toast('support-closed', t('closedToast'), t('closedToastBody'));
    else setProblem(t('errors.close'));
  };

  const isFinished = ticket.status === 'resolved' || ticket.status === 'closed';
  const notice =
    isFinished && ticket.reopenUntil
      ? t(ticket.status === 'resolved' ? 'reopenResolved' : 'reopenClosed', {
          date: dateOf(ticket.reopenUntil),
        })
      : null;

  return (
    <>
      <TicketHeader ticket={ticket} onClose={() => setIsConfirming(true)} />
      {problem ? (
        <p
          role="alert"
          className="flex animate-enter items-start gap-2 rounded-xl border border-danger-subtle bg-danger-bg px-4 py-3 text-body-sm text-fg"
        >
          <ShellIcon name="alert" size={16} className="mt-px shrink-0 text-icon-danger" />
          {problem}
        </p>
      ) : null}
      <TicketThread ticketId={ticket.id} thread={ticket.thread} />
      {ticket.canReply ? (
        <TicketReply onSend={send} notice={notice} />
      ) : (
        <Note
          tone="neutral"
          icon="lock"
          title={t('lockedTitle')}
          action={
            <Link
              href={HELP_CONTACT}
              className={cn(buttonVariants({ size: 'md' }), 'shrink-0 max-md:hidden')}
            >
              {t('newTicket')}
            </Link>
          }
        >
          <span className="flex flex-col gap-3">
            {t('lockedBody', { number: ticket.number })}
            <Link
              href={HELP_CONTACT}
              className={cn(buttonVariants({ size: 'md' }), 'h-12 w-full md:hidden')}
            >
              {t('newTicket')}
            </Link>
          </span>
        </Note>
      )}
      <ConfirmDialog
        confirmation={
          isConfirming
            ? {
                title: t('closeTitle'),
                body: t('closeBody'),
                action: t('close'),
                icon: 'check-circle',
                onConfirm: () => void confirmClose(),
              }
            : null
        }
        isBusy={isClosing}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  );
}

function TicketHeader({ ticket, onClose }: { ticket: SupportTicketDetail; onClose: () => void }) {
  const t = useTranslations('Help.Tickets');
  const tt = useTranslations('Help.Contact.topics');
  const timeOf = useTicketTime();
  return (
    <header className="flex animate-enter flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:flex-row md:items-start md:p-5">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-body-sm text-fg-secondary">
          <span className="font-semibold text-fg tabular-nums">
            {t('number', { number: ticket.number })}
          </span>
          <span aria-hidden>·</span>
          <span>{tt(ticket.topic)}</span>
          <TicketStatus status={ticket.status} />
        </div>
        <h2 className="text-h3 font-semibold break-words text-fg">{ticket.subject}</h2>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-body-sm text-fg-tertiary">
          <span>{t('sent', { time: timeOf(ticket.createdAt) })}</span>
          {ticket.relatedSession ? (
            <span>{t('relatedSession', { session: ticket.relatedSession })}</span>
          ) : null}
        </p>
      </div>
      {ticket.canClose ? (
        <Button variant="secondary" size="md" onClick={onClose} className="gap-1.5 max-md:h-11">
          <ShellIcon name="check-circle" size={16} />
          {t('close')}
        </Button>
      ) : null}
    </header>
  );
}
