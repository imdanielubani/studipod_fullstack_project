'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do with legal documents (presentation only). */
export function useLegalPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'legal.view'),
    canManage: hasPermission(permissions, 'legal.manage'),
  };
}
