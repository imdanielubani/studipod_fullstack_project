'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { notify } from '@/components/ui/toast';
import { joinSessionRoom } from '@/features/sessions/api/room-api';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import type { UpcomingGroup, UpcomingSession } from '../lib/sample-sessions';
import { useSessionsStore } from '../lib/sessions-store';
import { NoShowBanner, RebookCard } from './no-show-banner';
import { OVERLINE } from './session-bits';
import { SessionCard } from './session-card';
import { SessionDetails } from './session-details';
import { NoShowDialog } from './session-dialogs';
import { NothingUpcoming } from './sessions-states';
import { useSessionActions } from './use-session-actions';

/** Details sit beside the list from here up; below, they're their own page. */
export const DESKTOP_UP = '(min-width: 1024px)';

const GROUPS: readonly UpcomingGroup[] = ['today', 'thisWeek', 'nextWeek', 'later'];

type NoShowStage = 'waiting' | 'confirming' | 'marked' | 'done';

/**
 * Upcoming (design "Sessions, upcoming"): sessions grouped by Today, This week and Next week.
 * Desktop shows the chosen session's details in a 380px panel beside the list; phones and
 * tablets open them as their own page. The no-show preview adds the "hasn't joined" banner.
 */
export function UpcomingView({ isNoShowPreview }: { isNoShowPreview: boolean }) {
  const t = useTranslations('Sessions');
  const tt = useTranslations('Sessions.toasts');
  const upcoming = useSessionsStore((state) => state.upcoming);
  const inCalendar = useSessionsStore((state) => state.inCalendar);
  const markNoShow = useSessionsStore((state) => state.markNoShow);
  const isDesktop = useMediaQuery(DESKTOP_UP, false);
  const [selectedId, setSelectedId] = useState<string | null>(upcoming[0]?.id ?? null);
  const [noShow, setNoShow] = useState<NoShowStage | null>(isNoShowPreview ? 'waiting' : null);
  const [noShowSession, setNoShowSession] = useState<UpcomingSession | null>(null);
  const { onAction, dialogs } = useSessionActions();

  const waitingId = noShow === 'waiting' || noShow === 'confirming' ? upcoming[0]?.id : null;
  const selected = upcoming.find((entry) => entry.id === selectedId) ?? upcoming[0] ?? null;
  const waitingSession = upcoming.find((entry) => entry.id === waitingId) ?? null;

  const confirmNoShow = (session: UpcomingSession) => {
    markNoShow(session.id);
    setNoShowSession(session);
    setNoShow('marked');
    notify.success({
      id: `no-show-${session.id}`,
      title: tt('noShowTitle'),
      description: tt('noShowBody'),
      dismissLabel: tt('dismiss'),
    });
  };

  const backToRoom = () => {
    if (selected) void joinSessionRoom(selected.id);
    notify.info({
      id: 'video-room',
      title: t('noShow.roomSoonTitle'),
      description: t('noShow.roomSoonBody'),
      dismissLabel: tt('dismiss'),
    });
  };

  const groupLabel = (group: UpcomingGroup) =>
    waitingId && group === 'today' ? t('noShow.now') : t(`groups.${group}`);

  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-4 lg:flex-row lg:gap-5',
        upcoming.length === 0 ? 'flex-1' : 'lg:items-start',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {waitingSession ? (
          <NoShowBanner
            session={waitingSession}
            onKeepWaiting={() => setNoShow('done')}
            onMark={() => setNoShow('confirming')}
          />
        ) : null}
        {noShow === 'marked' && noShowSession ? (
          <RebookCard session={noShowSession} onDismiss={() => setNoShow('done')} />
        ) : null}

        {upcoming.length === 0 ? (
          <NothingUpcoming />
        ) : (
          GROUPS.map((group) => {
            const sessions = upcoming.filter((entry) => entry.group === group);
            if (sessions.length === 0) return null;
            return (
              <section key={group} aria-label={groupLabel(group)} className="flex flex-col gap-2">
                <h2 className={OVERLINE}>{groupLabel(group)}</h2>
                <ul className="flex enter-stagger flex-col gap-3">
                  {sessions.map((session) => (
                    <SessionCard
                      key={session.id}
                      session={session}
                      isSelected={isDesktop && selected?.id === session.id}
                      opensInPanel={isDesktop}
                      isInCalendar={inCalendar.includes(session.id)}
                      isWaiting={session.id === waitingId}
                      onSelect={setSelectedId}
                      onAction={onAction}
                    />
                  ))}
                </ul>
              </section>
            );
          })
        )}
      </div>

      {isDesktop && selected ? (
        <aside className="sticky top-6 w-[380px] shrink-0" aria-label={t('detail.overline')}>
          <div key={selected.id} className="animate-enter">
            <SessionDetails
              session={selected}
              variant="panel"
              isInCalendar={inCalendar.includes(selected.id)}
              isWaiting={selected.id === waitingId}
              onAction={onAction}
              onBackToRoom={backToRoom}
            />
          </div>
        </aside>
      ) : null}

      {dialogs}
      <NoShowDialog
        session={noShow === 'confirming' ? waitingSession : null}
        onCancel={() => setNoShow('waiting')}
        onConfirm={confirmNoShow}
      />
    </div>
  );
}
