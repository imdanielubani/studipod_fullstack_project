'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do with study groups (presentation only; the API decides). */
export function useGroupPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'groups.view'),
    canManage: hasPermission(permissions, 'groups.manage'),
    /** Exam names for the exam filter come from the users filter options (users.view). */
    canListExams: hasPermission(permissions, 'users.view'),
  };
}
