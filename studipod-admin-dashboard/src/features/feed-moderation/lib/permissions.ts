'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do in Feed (presentation only; the API decides). */
export function useFeedPermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'feed.view'),
    /** Hide, remove, restore, turn off comments, decide on reports. */
    canAct: hasPermission(permissions, 'feed.act'),
    /** Approve or decline posts held for review. */
    canReview: hasPermission(permissions, 'feed.review'),
    /** Pause and restore someone's posting. */
    canManageAccess: hasPermission(permissions, 'feed.posting_access'),
  };
}
