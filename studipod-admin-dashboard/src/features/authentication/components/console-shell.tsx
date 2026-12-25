'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useMemo, type ReactNode } from 'react';

import { AppShell, type ShellAdministrator } from '@/components/layout/app-shell';
import type { NavCounts } from '@/components/navigation/nav-list';
import { hasPermission } from '@/config/navigation';
import { useLiveAdminNotifications } from '@/features/admin-bell/api/use-live-admin-notifications';
import { useRequestCounts } from '@/features/examination-management/api/queries';
import { useFeedWaitingCount } from '@/features/feed-moderation/api/queries';
import { useLiveGroupReports } from '@/features/group-management/api/use-live-group-reports';
import { useLiveOpenReports } from '@/features/moderation-management/api/use-live-open-reports';
import { useLiveResourceReports } from '@/features/resource-management/api/use-live-resource-reports';
import { useSupportSummary } from '@/features/support-management/api/queries';
import { useAdminRealtimeConnection } from '@/services/realtime/use-admin-realtime';

import { describeAdministrator, describeSignIn } from '../lib/identity';
import { useDisplayedSession } from '../session/displayed-session';
import { signOut } from '../session/session-manager';

/** The app shell for the signed-in administrator. Rendered inside the session gate. */
export function ConsoleShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { administrator, currentSignIn, hasEnded } = useDisplayedSession();

  const shellAdministrator = useMemo<ShellAdministrator | null>(() => {
    if (!administrator) return null;
    const identity = describeAdministrator(administrator);
    return {
      ...identity,
      signInLine: currentSignIn ? describeSignIn(currentSignIn) : null,
      permissions: administrator.permissions,
    };
  }, [administrator, currentSignIn]);

  const canSeeCatalogue = administrator
    ? hasPermission(administrator.permissions, 'exams.view')
    : false;
  const requestCounts = useRequestCounts(canSeeCatalogue && !hasEnded);
  const waiting = canSeeCatalogue ? (requestCounts.data?.waiting ?? 0) : 0;
  // Tickets waiting for a first reply, from the support summary (refreshed every minute).
  const canSeeTickets = administrator
    ? hasPermission(administrator.permissions, 'tickets.view')
    : false;
  const supportSummary = useSupportSummary(canSeeTickets && !hasEnded);
  const pendingTickets = canSeeTickets ? (supportSummary.data?.waitingFirstReply ?? 0) : 0;
  // One /admin socket while signed in (none without NEXT_PUBLIC_WS_URL).
  useAdminRealtimeConnection(Boolean(administrator) && !hasEnded);
  // Open reports in the moderation queue: live from the socket, refreshed every minute.
  const canSeeModeration = administrator
    ? hasPermission(administrator.permissions, 'moderation.view')
    : false;
  const openReports = useLiveOpenReports(canSeeModeration && !hasEnded);
  // Reported feed items waiting for an admin.
  const canSeeFeed = administrator ? hasPermission(administrator.permissions, 'feed.view') : false;
  const feedWaiting = useFeedWaitingCount(canSeeFeed && !hasEnded);
  // Open reports about study groups: live from the socket, refreshed every minute.
  const canSeeGroups = administrator
    ? hasPermission(administrator.permissions, 'groups.view')
    : false;
  const groupReports = useLiveGroupReports(canSeeGroups && !hasEnded);
  // Resources with open reports, for Content › Reported resources.
  const canSeeResources = administrator
    ? hasPermission(administrator.permissions, 'resources.view')
    : false;
  const resourceReports = useLiveResourceReports(canSeeResources && !hasEnded);
  // The administrator's own bell: no permission needed to read it.
  const notifications = useLiveAdminNotifications(Boolean(administrator) && !hasEnded);
  const navCounts = useMemo<NavCounts>(
    () => ({
      'catalogue-requests': waiting,
      support: pendingTickets,
      tickets: pendingTickets,
      moderation: openReports,
      feed: feedWaiting,
      groups: groupReports,
      content: resourceReports,
      'reported-resources': resourceReports,
    }),
    [waiting, pendingTickets, openReports, feedWaiting, groupReports, resourceReports],
  );

  const handleSignOut = useCallback(() => {
    void signOut('signed-out');
    router.replace('/sign-in');
  }, [router]);

  // The session gate renders this only for a confirmed session.
  if (!shellAdministrator) return null;

  return (
    <AppShell
      administrator={shellAdministrator}
      onSignOut={handleSignOut}
      isSessionEnded={hasEnded}
      navCounts={navCounts}
      notifications={notifications}
    >
      {children}
    </AppShell>
  );
}
