'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do with support tickets (presentation only; the API decides). */
export function useSupportPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'tickets.view'),
    /** Reply, write internal notes, change status, priority and category. */
    canReply: hasPermission(permissions, 'tickets.reply'),
    canAssign: hasPermission(permissions, 'tickets.assign'),
    /** Who holds the support role is managed on the Administration pages. */
    canManageAdmins: hasPermission(permissions, 'admins.view'),
  };
}
