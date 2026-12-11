'use client';

import { useTranslations } from 'next-intl';

import { personOf, statusTone, type UpcomingSession } from '../lib/sample-sessions';
import { StatusBadge } from './session-bits';

/** "Confirmed", "Proposed · waiting for Rahul", "In progress · waiting". */
export function SessionStatusBadge({
  session,
  isWaiting = false,
}: {
  session: UpcomingSession;
  isWaiting?: boolean;
}) {
  const t = useTranslations('Sessions');
  if (isWaiting) return <StatusBadge tone="warning">{t('noShow.statusWaiting')}</StatusBadge>;
  const { firstName } = personOf(session.partnerId);
  const label =
    session.status === 'confirmed'
      ? t('status.confirmed')
      : session.status === 'rescheduled'
        ? t('status.rescheduled', { name: firstName })
        : t('status.proposed', { name: firstName });
  // Phones: "Waiting for Rahul", "Rescheduled".
  const short =
    session.status === 'confirmed'
      ? label
      : session.status === 'rescheduled'
        ? t('status.rescheduledShort')
        : t('status.proposedShort', { name: firstName });
  return (
    <StatusBadge key={session.status} tone={statusTone(session.status)} className="animate-pop">
      <span className="md:hidden">{short}</span>
      <span className="hidden md:inline">{label}</span>
    </StatusBadge>
  );
}
