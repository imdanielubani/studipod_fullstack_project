'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do in the Resource library (the API decides too). */
export function useResourcePermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'resources.view'),
    canManage: hasPermission(permissions, 'resources.manage'),
    /** Adding an exam or a category from the Add resource dialog. */
    canManageCatalogue: hasPermission(permissions, 'exams.manage'),
  };
}
