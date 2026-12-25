'use client';

import { useTranslations } from 'next-intl';

import { Avatar } from '@/features/app-shell/components/avatar';
import { HistoryFeedback } from '@/features/feedback/components/history-feedback';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, type PastSession } from '../../lib/sample-sessions';
import { OVERLINE, StatusBadge, type BadgeTone } from '../session-bits';
import { showDates } from '../../lib/session-dates';

const OUTCOME_TONES: Readonly<Record<PastSession['outcome'], BadgeTone>> = {
  completed: 'success',
  noShow: 'danger',
  cancelled: 'neutral',
  declined: 'neutral',
  expired: 'neutral',
};

/** "Completed", "No-show · Ben Turner", "Cancelled by Rahul", "Declined by you". */
function OutcomeBadge({ session }: { session: PastSession }) {
  const t = useTranslations('Sessions.history.outcome');
  const partner = personOf(session.partnerId);
  const isYou = session.by === 'you';
  const label = {
    completed: () => t('completed'),
    noShow: () => (isYou ? t('noShowYou') : t('noShow', { name: partner.name })),
    cancelled: () =>
      isYou ? t('cancelledByYou') : t('cancelledBy', { firstName: partner.firstName }),
    declined: () =>
      isYou ? t('declinedByYou') : t('declinedBy', { firstName: partner.firstName }),
    expired: () => (isYou ? t('noReplyYou') : t('noReply', { firstName: partner.firstName })),
  }[session.outcome]();
  return <StatusBadge tone={OUTCOME_TONES[session.outcome]}>{label}</StatusBadge>;
}

/** Opens the dispute popup for a no-show marked against you. */
export type OnDispute = (session: PastSession) => void;

/**
 * Under a no-show marked against you: Dispute while you still can, then how it's going.
 */
function DisputeLine({ session, onDispute }: { session: PastSession; onDispute?: OnDispute }) {
  const t = useTranslations('Sessions.history.dispute');
  if (session.canDispute && onDispute) {
    return (
      <button
        type="button"
        onClick={() => onDispute(session)}
        aria-label={t('actionLabel', { subject: session.subject, date: showDates(session.date) })}
        className="-my-1 cursor-pointer self-start rounded-sm py-1 text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('action')}
      </button>
    );
  }
  if (!session.dispute || session.dispute === 'none') return null;
  return <span className="text-caption text-fg-tertiary">{t(session.dispute)}</span>;
}

function Outcome({ session, onDispute }: { session: PastSession; onDispute?: OnDispute }) {
  return (
    <span className="flex flex-col items-end gap-1 md:items-start">
      <OutcomeBadge session={session} />
      <DisputeLine session={session} onDispute={onDispute} />
      <HistoryFeedback session={session} />
    </span>
  );
}

function useLength() {
  const t = useTranslations('Sessions.history');
  return (session: PastSession) =>
    session.minutes === null ? t('noLength') : t('minutes', { minutes: session.minutes });
}

const HEAD = `px-3 py-3 text-left first:pl-5 last:pr-5 lg:px-4 ${OVERLINE}`;
const CELL = 'px-3 py-3 align-middle first:pl-5 last:pr-5 lg:px-4';

/**
 * Tablet and desktop: History as a real table (DATE, SESSION, PARTNER, LENGTH, STATUS) in a
 * white card. Tablets drop the LENGTH column and show the length under the session instead.
 * Each page's rows rise in turn.
 */
export function HistoryTable({
  rows,
  caption,
  animationKey,
  onDispute,
}: {
  rows: readonly PastSession[];
  caption: string;
  animationKey: string;
  onDispute?: OnDispute;
}) {
  const t = useTranslations('Sessions.history');
  const lengthOf = useLength();
  return (
    <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">{caption}</caption>
        <colgroup>
          <col className="w-[140px] lg:w-[180px]" />
          <col />
          <col className="w-[164px] lg:w-[200px]" />
          <col className="hidden w-[100px] lg:table-column" />
          <col className="w-[180px] lg:w-[200px]" />
        </colgroup>
        <thead className="bg-canvas">
          <tr>
            <th scope="col" className={HEAD}>
              {t('columns.date')}
            </th>
            <th scope="col" className={HEAD}>
              {t('columns.session')}
            </th>
            <th scope="col" className={HEAD}>
              {t('columns.partner')}
            </th>
            <th scope="col" className={`hidden lg:table-cell ${HEAD}`}>
              {t('columns.length')}
            </th>
            <th scope="col" className={HEAD}>
              {t('columns.status')}
            </th>
          </tr>
        </thead>
        <tbody key={animationKey} className="enter-stagger">
          {rows.map((session) => {
            const partner = personOf(session.partnerId);
            return (
              <tr key={session.id} className="border-t border-line">
                <td className={`${CELL} text-body-sm text-fg`}>
                  {t('dateTime', {
                    date: showDates(session.date),
                    start: formatClock(session.start),
                  })}
                </td>
                <td className={CELL}>
                  <span className="block text-body-sm font-medium text-fg">{session.subject}</span>
                  <span className="block text-caption text-fg-tertiary lg:hidden">
                    {t('lengthLabel', { length: lengthOf(session) })}
                  </span>
                </td>
                <td className={CELL}>
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar
                      initials={partner.initials}
                      tone={partner.tone}
                      photoUrl={partner.photoUrl}
                      size={24}
                    />
                    <span className="min-w-0 truncate text-body-sm text-fg">{partner.name}</span>
                  </span>
                </td>
                <td className={`hidden lg:table-cell ${CELL} text-body-sm text-fg-secondary`}>
                  {lengthOf(session)}
                </td>
                <td className={CELL}>
                  <Outcome session={session} onDispute={onDispute} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Phones: one card with a row per session (subject, when and who, length, outcome). */
export function HistoryCards({
  rows,
  label,
  animationKey,
  onDispute,
}: {
  rows: readonly PastSession[];
  label: string;
  animationKey: string;
  onDispute?: OnDispute;
}) {
  const t = useTranslations('Sessions.history');
  const lengthOf = useLength();
  return (
    <ul
      key={animationKey}
      aria-label={label}
      className="flex enter-stagger flex-col overflow-hidden rounded-2xl border border-line bg-surface md:hidden"
    >
      {rows.map((session) => {
        const partner = personOf(session.partnerId);
        return (
          <li
            key={session.id}
            className="flex items-start gap-3 border-t border-line px-4 py-3.5 first:border-t-0"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-body-md font-medium text-fg">{session.subject}</p>
              <p className="text-body-sm text-fg-secondary">
                {t('dateTime', {
                  date: showDates(session.date),
                  start: formatClock(session.start),
                })}{' '}
                · {partner.name}
              </p>
              <p className="text-caption text-fg-tertiary">
                {t('lengthLabel', { length: lengthOf(session) })}
              </p>
            </div>
            <Outcome session={session} onDispute={onDispute} />
          </li>
        );
      })}
    </ul>
  );
}
