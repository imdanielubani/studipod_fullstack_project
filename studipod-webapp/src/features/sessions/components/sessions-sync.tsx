'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { notify } from '@/components/ui/toast';
import { shortDate } from '@/features/calendar/lib/calendar-dates';
import { usePartnersList, usePartnersOverview } from '@/features/matching/hooks/use-partners';
import { useRealtime, useRealtimeRestored } from '@/lib/realtime';

import { sessionsSource, type SessionsApi } from '../api';
import {
  problemOf,
  SESSIONS_BADGE_REFRESH_MS,
  sessionsApi,
  sessionsKeys,
  useSessionsOverview,
  type SessionsProblem,
} from '../hooks/use-sessions';
import { registerPeople, type Person } from '../lib/sample-sessions';
import { toneFor, zoned } from '../lib/session-mapper';
import { useSessionsStore, type RemoteChange } from '../lib/sessions-store';

/** With the built-in sample there is nothing to load: the sync does nothing. */
const IS_SAMPLE = sessionsSource() === 'sample';

/** "Sat 12 Dec" for a date from the API, in the candidate's time zone. */
function dayOf(iso: string | null): string | null {
  return iso ? shortDate(zoned(iso).date) : null;
}

/** Explains a Sessions error in a toast; returns the problem for screens that show more. */
export function useSessionsProblemToast(): (error: unknown) => SessionsProblem {
  const t = useTranslations('Sessions.live');
  return (error) => {
    const problem = problemOf(error);
    const weekly = useSessionsStore.getState().weekly;
    const content = {
      weeklyLimit: () => ({
        title: t('weeklyLimitTitle'),
        description: t('weeklyLimitBody', {
          limit: weekly?.limit ?? 0,
          date:
            dayOf(problem.kind === 'weeklyLimit' ? problem.resetsAt : null) ??
            dayOf(weekly?.resetsAt ?? null) ??
            '',
        }),
      }),
      restricted: () => ({
        title: t('restrictedTitle'),
        description: t('restrictedBody', {
          date: dayOf(problem.kind === 'restricted' ? problem.until : null) ?? '',
        }),
      }),
      tooEarly: () => ({ title: t('failedTitle'), description: t('tooEarlyBody') }),
      alreadyDisputed: () => ({ title: t('failedTitle'), description: t('alreadyDisputedBody') }),
      other: () => ({ title: t('failedTitle'), description: t('failedBody') }),
    }[problem.kind]();
    notify.error({ id: `sessions-${problem.kind}`, ...content, dismissLabel: t('dismiss') });
    return problem;
  };
}

function send(api: SessionsApi, change: RemoteChange): Promise<unknown> {
  switch (change.kind) {
    case 'accept':
      return api.accept(change.id);
    case 'decline':
      return api.decline(change.id);
    case 'newTime':
      return api.newTime(change.id, change.startsAt);
    case 'withdraw':
      return api.withdraw(change.id);
    case 'cancel':
      return api.cancel(change.id, {
        reason: change.reason,
        ...(change.message ? { message: change.message } : {}),
      });
    case 'noShow':
      return api.markNoShow(change.id, change.userId);
    case 'dispute':
      return api.dispute(change.id, change.message);
  }
}

/**
 * Keeps the shared sessions store in step with the API: loads every session list and the
 * booking rules, sends each change the screens make, and loads your partners and exams for
 * New session. Screens that show sessions render it once.
 */
export function SessionsSync() {
  return IS_SAMPLE ? null : <LiveSessionsSync />;
}

/**
 * Mounted once by the app frame: loads the session lists on every page, so the Sessions
 * badge counts the real requests waiting for your answer, and checks again every minute
 * (a partner's new request, or a session an admin cancelled). A `session:updated` event
 * loads them straight away.
 */
export function SessionsBadgeSync() {
  return IS_SAMPLE ? null : <LiveSessionsBadgeSync />;
}

/** Any change to one of your sessions (or events missed while offline): load them again. */
function useSessionsRealtime() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: sessionsKeys.all });
  useRealtime('session:updated', refresh);
  useRealtimeRestored('/notifications', refresh);
}

function LiveSessionsBadgeSync() {
  useSessionsRealtime();
  const { data } = useSessionsOverview({ refetchEveryMs: SESSIONS_BADGE_REFRESH_MS });
  useEffect(() => {
    if (!data) return;
    const store = useSessionsStore.getState();
    store.hydrate(data, store.today);
  }, [data]);
  return null;
}

function LiveSessionsSync() {
  const queryClient = useQueryClient();
  const overview = useSessionsOverview();
  const partners = usePartnersList();
  const exams = usePartnersOverview();
  const showProblem = useSessionsProblemToast();
  const { refetch } = overview;

  useEffect(() => {
    const store = useSessionsStore.getState();
    if (overview.data) {
      store.hydrate(overview.data, store.today);
      return;
    }
    if (overview.isError && !store.overview) store.setStatus('error');
    else if (overview.isPending && !store.overview) store.setStatus('loading');
  }, [overview.data, overview.isError, overview.isPending]);

  useEffect(() => {
    if (!partners.data) return;
    const people: Person[] = partners.data.map((partner) => ({
      id: partner.id,
      name: partner.name,
      firstName: partner.firstName,
      initials: partner.initials,
      tone: toneFor(partner.id),
      profession: partner.profession,
      city: partner.city,
      isSameTimezone: true,
      isOnline: false,
      isConnected: true,
    }));
    registerPeople(people);
    useSessionsStore.getState().setPartners(people.map((person) => person.id));
  }, [partners.data]);

  useEffect(() => {
    if (exams.data) useSessionsStore.getState().setExams(exams.data.myExams);
  }, [exams.data]);

  useEffect(() => {
    const remote = (change: RemoteChange) => {
      void (async () => {
        try {
          await send(await sessionsApi(), change);
        } catch (error) {
          showProblem(error);
        } finally {
          // The API's answer replaces what the screen shows, whether or not it worked.
          await queryClient.invalidateQueries({ queryKey: sessionsKeys.all });
        }
      })();
    };
    useSessionsStore.getState().connect(remote, () => {
      useSessionsStore.getState().setStatus('loading');
      void refetch();
    });
    return () => useSessionsStore.getState().connect(null, null);
    // showProblem only reads translations; connecting once per client is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, refetch]);

  return null;
}
