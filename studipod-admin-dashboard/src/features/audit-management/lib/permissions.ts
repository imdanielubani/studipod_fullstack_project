'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** Whether the signed-in administrator may read the audit log (presentation only; the API decides). */
export function useAuditPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return { canView: hasPermission(permissions, 'audit.view') };
}
