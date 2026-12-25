'use client';

import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

export type BillingPermissions = {
  canView: boolean;
  /** Cancel or resume subscriptions, refunds, complimentary plans and settings. */
  canManage: boolean;
  /** Create, edit, order, publish and hide plans. */
  canManagePlans: boolean;
};

/** What the administrator may do in Billing; changes need billing.view as well (the API decides too). */
export function billingPermissions(permissions: ReadonlyArray<string>): BillingPermissions {
  const canView = hasPermission(permissions, 'billing.view');
  return {
    canView,
    canManage: canView && hasPermission(permissions, 'billing.manage'),
    canManagePlans: canView && hasPermission(permissions, 'plans.manage'),
  };
}

export function useBillingPermissions(): BillingPermissions {
  return billingPermissions(useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS);
}
