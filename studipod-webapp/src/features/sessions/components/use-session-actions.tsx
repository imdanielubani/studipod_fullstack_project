'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { notify } from '@/components/ui/toast';
import { formatClock } from '@/lib/utilities/clock';

import { longWeekday, personOf, type TimeSlot, type UpcomingSession } from '../lib/sample-sessions';
import { useSessionsStore, type CancelDetails } from '../lib/sessions-store';
import type { SessionAction } from './session-card';
import { CancelSessionDialog, RescheduleDialog } from './session-dialogs';
import { showDates } from '../lib/session-dates';

type Options = {
  /** After a session is cancelled (the details page goes back to the list). */
  onCancelled?: () => void;
  /** Where focus goes once a popup closes and its session may be gone. */
  onClosed?: () => void;
};

/**
 * The ⋯ menu's actions for a session: Reschedule and Cancel open their popups, Add to
 * calendar acts at once. Each ends with the design's toast. Returns the handler and the
 * popups to render.
 */
export function useSessionActions({ onCancelled, onClosed }: Options = {}): {
  onAction: (action: SessionAction, session: UpcomingSession) => void;
  dialogs: ReactNode;
} {
  const t = useTranslations('Sessions.toasts');
  const addToCalendar = useSessionsStore((state) => state.addToCalendar);
  const cancelSession = useSessionsStore((state) => state.cancelSession);
  const rescheduleSession = useSessionsStore((state) => state.rescheduleSession);
  const markNoShow = useSessionsStore((state) => state.markNoShow);
  const [cancelling, setCancelling] = useState<UpcomingSession | null>(null);
  const [rescheduling, setRescheduling] = useState<UpcomingSession | null>(null);

  const onAction = (action: SessionAction, session: UpcomingSession) => {
    if (action === 'cancel') setCancelling(session);
    if (action === 'reschedule') setRescheduling(session);
    if (action === 'markNoShow') {
      markNoShow(session.id);
      notify.success({
        id: `no-show-${session.id}`,
        title: t('noShowTitle'),
        description: t('noShowBody'),
        dismissLabel: t('dismiss'),
      });
    }
    if (action === 'addToCalendar') {
      addToCalendar(session.id);
      notify.success({
        id: `calendar-${session.id}`,
        title: t('addedTitle'),
        description: t('addedBody', {
          title: session.title,
          name: personOf(session.partnerId).name,
          date: showDates(session.date),
          start: formatClock(session.start),
          end: formatClock(session.end),
        }),
        dismissLabel: t('dismiss'),
      });
    }
  };

  const confirmCancel = (session: UpcomingSession, details: CancelDetails) => {
    setCancelling(null);
    cancelSession(session.id, details);
    notify.success({
      id: `cancelled-${session.id}`,
      title: t('cancelledTitle'),
      description: t('cancelledBody', { name: personOf(session.partnerId).name }),
      dismissLabel: t('dismiss'),
    });
    onCancelled?.();
  };

  const confirmReschedule = (session: UpcomingSession, slot: TimeSlot) => {
    setRescheduling(null);
    rescheduleSession(session.id, slot);
    notify.success({
      id: `rescheduled-${session.id}`,
      title: t('rescheduledTitle'),
      description: t('rescheduledBody', {
        name: personOf(session.partnerId).name,
        date: showDates(slot.date),
        start: formatClock(slot.start),
        oldDay: longWeekday(session.weekday),
      }),
      dismissLabel: t('dismiss'),
    });
  };

  const dialogs = (
    <>
      <CancelSessionDialog
        session={cancelling}
        onCancel={() => setCancelling(null)}
        onConfirm={confirmCancel}
        onRescheduleInstead={(session) => {
          setCancelling(null);
          setRescheduling(session);
        }}
        onClosed={onClosed}
      />
      <RescheduleDialog
        session={rescheduling}
        onCancel={() => setRescheduling(null)}
        onConfirm={confirmReschedule}
        onClosed={onClosed}
      />
    </>
  );

  return { onAction, dialogs };
}
