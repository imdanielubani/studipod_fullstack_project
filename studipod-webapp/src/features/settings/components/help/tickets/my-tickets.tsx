'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import type { SupportTicket } from '../../../api';
import { ticketHref } from '../../../lib/help-articles';
import { useSupportTicketsStore } from '../../../lib/support-tickets-store';
import { SettingsCard } from '../../settings-ui';
import { TicketStatus, UnreadDot, useTicketTime } from './ticket-parts';

/** Loads My tickets and the unread count once the page shows them. */
export function useLoadSupportTickets() {
  const refresh = useSupportTicketsStore((state) => state.refresh);
  useEffect(() => {
    void refresh();
  }, [refresh]);
}

/**
 * My tickets (under the Contact support form): each ticket with its number, subject, status
 * and when it last changed, newest activity first. A blue dot marks a reply not yet read.
 * Each row opens the ticket's conversation.
 */
export function MyTickets() {
  const t = useTranslations('Help.Tickets');
  const tc = useTranslations('Settings.Common');
  const titleId = useId();
  const tickets = useSupportTicketsStore((state) => state.tickets);
  const status = useSupportTicketsStore((state) => state.status);
  const loadTickets = useSupportTicketsStore((state) => state.loadTickets);
  useLoadSupportTickets();

  return (
    <SettingsCard title={t('listTitle')} subtitle={t('listSubtitle')} titleId={titleId} keepTitle>
      {status === 'error' ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <p role="alert" className="min-w-0 flex-1 text-body-sm text-danger-fg">
            {t('listError')}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void loadTickets()}>
            {tc('retry')}
          </Button>
        </div>
      ) : null}
      {tickets === null && status !== 'error' ? (
        <span
          aria-hidden
          className="block h-16 w-full rounded-xl bg-subtle motion-safe:animate-pulse"
        />
      ) : null}
      {tickets?.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">{t('listEmpty')}</p>
      ) : null}
      {tickets && tickets.length > 0 ? (
        <ul aria-labelledby={titleId} className="-mx-2 flex flex-col">
          {tickets.map((ticket) => (
            <TicketRow key={ticket.id} ticket={ticket} />
          ))}
        </ul>
      ) : null}
    </SettingsCard>
  );
}

function TicketRow({ ticket }: { ticket: SupportTicket }) {
  const t = useTranslations('Help.Tickets');
  const timeOf = useTicketTime();
  return (
    <li className="animate-enter border-b border-line last:border-b-0">
      <Link
        href={ticketHref(ticket.id)}
        aria-label={`${t('rowLabel', { number: ticket.number, subject: ticket.subject })}${
          ticket.unread ? `, ${t('newReply')}` : ''
        }`}
        className="group flex items-center gap-3 rounded-lg px-2 py-3 transition-colors duration-150 ease-out hover:bg-canvas focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle"
      >
        <span className="grid w-2 shrink-0 place-items-center">
          {ticket.unread ? <UnreadDot /> : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-body-sm font-semibold text-fg-secondary tabular-nums">
              {t('number', { number: ticket.number })}
            </span>
            <span
              className={
                ticket.unread
                  ? 'min-w-0 truncate text-body-md font-semibold text-fg'
                  : 'min-w-0 truncate text-body-md text-fg'
              }
            >
              {ticket.subject}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-fg-tertiary">
            <TicketStatus status={ticket.status} />
            <time dateTime={ticket.lastActivityAt}>
              {t('lastActivity', { time: timeOf(ticket.lastActivityAt) })}
            </time>
          </span>
        </span>
        <ShellIcon
          name="chev-right"
          size={18}
          className="shrink-0 text-icon transition-transform duration-150 ease-out group-hover:translate-x-0.5"
        />
      </Link>
    </li>
  );
}
