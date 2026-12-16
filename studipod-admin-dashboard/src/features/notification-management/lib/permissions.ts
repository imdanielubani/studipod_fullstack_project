'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do in Notifications (presentation only; the API decides). */
export function useNotificationPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'notifications.view'),
    canManage: hasPermission(permissions, 'notifications.manage'),
    /** Send an announcement to every candidate. */
    canAnnounce: hasPermission(permissions, 'notifications.announce'),
  };
}
