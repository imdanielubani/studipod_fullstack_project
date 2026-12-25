'use client';

import { CreditCard, LifeBuoy, Video, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import type { CSSProperties, ReactNode } from 'react';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { TransactionList } from '@/features/subscription-management/components/transaction-list';
import { cn } from '@/lib/utils';

import type { DashboardOverview } from '../api/contract';
import {
  NOT_TRACKED,
  PRIORITY_BADGES,
  TOPIC_LABELS,
  age,
  clockTime,
  formatCount,
  initialsOf,
  ticketTitle,
  type KpiCard,
} from '../lib/present';

/** Cards rise in one after another; reduced motion shows them in place. */
export const ENTER =
  'motion-safe:animate-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-both motion-safe:duration-200 motion-safe:ease-ui-out';
export const enterDelay = (index: number): CSSProperties => ({
  animationDelay: `${index * 40}ms`,
});

const CARD = 'rounded-xl border border-line bg-surface p-5 shadow-elevation-sm';

/** Tiles that open the page behind their number. */
const TILE_LINKS: Readonly<Record<string, { href: Route; page: string }>> = {
  openTickets: { href: '/support' as Route, page: 'Support' },
  activeSubscriptions: { href: '/billing/subscriptions' as Route, page: 'Subscriptions' },
  monthlyRecurringRevenue: { href: '/billing' as Route, page: 'Billing' },
};

export function KpiTile({ card, index }: { card: KpiCard; index: number }) {
  const content = (
    <>
      <p className="text-body-sm text-fg-secondary">{card.label}</p>
      <p className="text-h2 font-bold tracking-[-0.24px] text-fg tabular-nums">{card.value}</p>
      <p className="text-caption text-fg-secondary">{card.detail}</p>
    </>
  );
  const link = TILE_LINKS[card.key];
  if (!link || card.detail === NOT_TRACKED) {
    return (
      <div className={cn(CARD, 'flex flex-col gap-1.5', ENTER)} style={enterDelay(index)}>
        {content}
      </div>
    );
  }
  return (
    <Link
      href={link.href}
      aria-label={`${card.label}: ${card.value}. ${card.detail}. Open ${link.page}`}
      className={cn(
        CARD,
        'flex flex-col gap-1.5 transition-[border-color,box-shadow] duration-150 ease-ui-out hover:border-line-strong hover:shadow-elevation-lg focus-visible:shadow-focus focus-visible:outline-none',
        ENTER,
      )}
      style={enterDelay(index)}
    >
      {content}
    </Link>
  );
}

export function KpiTileSkeleton() {
  return (
    <div className={cn(CARD, 'flex h-[90px] flex-col gap-2')}>
      <Skeleton className="h-3 w-[90px]" />
      <Skeleton className="h-6 w-[130px] max-w-full" />
    </div>
  );
}

export function WidgetSkeleton() {
  return (
    <div className={cn(CARD, 'flex h-32 flex-col gap-3')}>
      <Skeleton className="h-3.5 w-[140px]" />
      <Skeleton className="h-3 w-[252px] max-w-full" />
      <Skeleton className="h-3 w-[220px] max-w-full" />
      <Skeleton className="h-3 w-[252px] max-w-full" />
    </div>
  );
}

function Widget({
  title,
  link,
  index,
  children,
}: {
  title: string;
  link?: { href: Route; label: string };
  index: number;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(CARD, 'flex flex-col gap-4', ENTER)}
      style={enterDelay(index)}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-h4 font-semibold text-fg">{title}</h2>
        {link ? (
          <Link
            href={link.href}
            className="hover:text-link-hover shrink-0 rounded-sm text-caption font-medium text-link transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {link.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Row({
  leading,
  title,
  meta,
  badge,
  href,
}: {
  leading: ReactNode;
  title: string;
  meta: string;
  badge?: ReactNode;
  /** Makes the whole row a link (for example to the ticket in Support). */
  href?: Route;
}) {
  const content = (
    <>
      {leading}
      <div className="flex min-w-0 flex-1 flex-col gap-px">
        <p className="truncate text-body-sm font-medium text-fg">{title}</p>
        <p className="truncate text-caption text-fg-secondary">{meta}</p>
      </div>
      {badge}
    </>
  );
  if (!href) return <li className="flex items-center gap-3">{content}</li>;
  return (
    <li>
      <Link
        href={href}
        className="-m-1.5 flex items-center gap-3 rounded-lg p-1.5 transition-colors duration-150 ease-ui-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
      >
        {content}
      </Link>
    </li>
  );
}

function RowIcon({ icon: Icon, urgent }: { icon: LucideIcon; urgent: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full',
        urgent ? 'bg-danger-bg text-icon-danger' : 'bg-subtle text-icon-strong',
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}

function Quiet({ icon: Icon, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-body-sm text-fg-secondary">
      {Icon ? <Icon aria-hidden className="size-4 text-icon" /> : null}
      {children}
    </p>
  );
}

type WidgetsProps = { overview: DashboardOverview; now: Date; canOpenAuditLog: boolean };

/** Pending tickets, recent payments, failed video sessions and the activity log. */
export function DashboardWidgets({ overview, now, canOpenAuditLog }: WidgetsProps) {
  const widgets: ReactNode[] = [];
  const { pendingTickets, recentPayments, failedVideoSessions, activity } = overview;

  if (pendingTickets) {
    widgets.push(
      <Widget
        key="tickets"
        title="Pending tickets"
        index={widgets.length}
        link={
          pendingTickets.total > 0
            ? { href: '/support' as Route, label: `See all ${formatCount(pendingTickets.total)}` }
            : undefined
        }
      >
        {pendingTickets.items.length === 0 ? (
          <Quiet>No tickets waiting for a reply.</Quiet>
        ) : (
          <ul className="flex flex-col gap-4">
            {pendingTickets.items.map((ticket) => {
              const priority = PRIORITY_BADGES[ticket.priority];
              const meta = [
                ticket.candidateName,
                TOPIC_LABELS[ticket.topic],
                age(ticket.createdAt, now),
              ];
              if (ticket.overdue) meta.push('overdue');
              return (
                <Row
                  key={ticket.id}
                  leading={<RowIcon icon={LifeBuoy} urgent={priority.tone === 'danger'} />}
                  title={ticketTitle(ticket.reference, ticket.subject)}
                  meta={meta.join(' · ')}
                  href={`/support/${encodeURIComponent(ticket.id)}` as Route}
                  badge={
                    <Badge tone={priority.tone} showDot>
                      {priority.label}
                    </Badge>
                  }
                />
              );
            })}
          </ul>
        )}
      </Widget>,
    );
  }
  if (recentPayments) {
    widgets.push(
      <Widget
        key="payments"
        title="Recent payments"
        index={widgets.length}
        link={
          recentPayments.tracked
            ? { href: '/billing/transactions' as Route, label: 'See all' }
            : undefined
        }
      >
        {!recentPayments.tracked ? (
          <Quiet icon={CreditCard}>{NOT_TRACKED}</Quiet>
        ) : recentPayments.items.length === 0 ? (
          <Quiet icon={CreditCard}>No payments yet.</Quiet>
        ) : (
          <TransactionList items={recentPayments.items} />
        )}
      </Widget>,
    );
  }
  if (failedVideoSessions) {
    widgets.push(
      <Widget key="video" title="Failed video sessions" index={widgets.length}>
        <Quiet icon={Video}>{NOT_TRACKED}</Quiet>
      </Widget>,
    );
  }
  if (activity) {
    widgets.push(
      <Widget
        key="activity"
        title="Activity log"
        index={widgets.length}
        link={canOpenAuditLog ? { href: '/audit-logs' as Route, label: 'See all' } : undefined}
      >
        {activity.items.length === 0 ? (
          <Quiet>No activity yet.</Quiet>
        ) : (
          <ul className="flex flex-col gap-4">
            {activity.items.map((item) => (
              <Row
                key={item.id}
                leading={
                  <Avatar
                    initials={initialsOf(item.administrator.name)}
                    photoUrl={item.administrator.photoUrl ?? null}
                    className="size-6 text-caption"
                  />
                }
                title={item.administrator.name}
                meta={`${item.description} · ${clockTime(item.createdAt, now)}`}
              />
            ))}
          </ul>
        )}
      </Widget>,
    );
  }

  if (widgets.length === 0) return null;
  return <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">{widgets}</div>;
}
