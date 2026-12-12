'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do with matching (presentation only; the API decides). */
export function useMatchingPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'matching.view'),
    canManage: hasPermission(permissions, 'matching.manage'),
  };
}
