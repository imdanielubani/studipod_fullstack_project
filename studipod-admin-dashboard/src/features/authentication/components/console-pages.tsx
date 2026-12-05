'use client';

import { SectionPage } from '@/components/layout/section-page';
import { hasPermission } from '@/config/navigation';

import { useDisplayedSession } from '../session/displayed-session';

/** Shared empty list for pages rendered without an administrator. */
const NO_PERMISSIONS: ReadonlyArray<string> = [];

type NavDestinationProps = {
  title: string;
  groupLabel: string;
  groupHref: string;
  permission: string;
};

/** A sidebar destination, checked against the signed-in administrator's permissions. */
export function NavDestinationPage({
  title,
  groupLabel,
  groupHref,
  permission,
}: NavDestinationProps) {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return (
    <SectionPage
      title={title}
      breadcrumb={[{ label: groupLabel, href: groupHref }, { label: title }]}
      isAllowed={hasPermission(permissions, permission)}
      permission={permission}
    />
  );
}
