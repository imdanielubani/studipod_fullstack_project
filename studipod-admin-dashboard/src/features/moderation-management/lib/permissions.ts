'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];
const NO_ROLES: ReadonlyArray<string> = [];

/** What the signed-in administrator may do in Moderation (presentation only; the API decides). */
export function useModerationPermissions() {
  const administrator = useDisplayedSession().administrator;
  const permissions = administrator?.permissions ?? NO_PERMISSIONS;
  const roles = administrator?.roles ?? NO_ROLES;
  return {
    adminId: administrator?.id ?? null,
    canView: hasPermission(permissions, 'moderation.view'),
    canManage: hasPermission(permissions, 'moderation.manage'),
    canReadMessages: hasPermission(permissions, 'moderation.messages'),
    isSuperAdmin: roles.includes('super-admin') || permissions.includes('*'),
  };
}
