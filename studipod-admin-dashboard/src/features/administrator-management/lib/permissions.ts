'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/**
 * What the signed-in administrator may do with administrators and roles (presentation
 * only; the API decides, and each detail answers with what this person may do there).
 */
export function useTeamPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  const canView = hasPermission(permissions, 'admins.view');
  return {
    canView,
    canManage: canView && hasPermission(permissions, 'admins.manage'),
    canSeeAudit: hasPermission(permissions, 'audit.view'),
  };
}
