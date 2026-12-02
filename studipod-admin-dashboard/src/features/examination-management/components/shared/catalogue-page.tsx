'use client';

import type { ReactNode } from 'react';

import { PageContent, PageHeader, type HeaderStat } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';
import { cn } from '@/lib/utils';

import { NoAccess } from './states';

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** What the signed-in administrator may do with the catalogue (presentation only). */
export function useCataloguePermissions() {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  return {
    canView: hasPermission(permissions, 'exams.view'),
    canManage: hasPermission(permissions, 'exams.manage'),
    canImport: hasPermission(permissions, 'exams.import'),
  };
}

/**
 * Header (breadcrumb Examinations / title, stats, actions) and the white card
 * that holds the list. Without exams.view the card explains why it is empty.
 */
export function CataloguePage({
  title,
  description,
  stats,
  actions,
  toolbar,
  children,
}: {
  title: string;
  description: string;
  stats?: ReadonlyArray<HeaderStat>;
  /** Desktop header actions; tablets and phones show them in the toolbar instead. */
  actions?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  const { canView } = useCataloguePermissions();
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        breadcrumb={[{ label: 'Examinations', href: '/examinations' }, { label: title }]}
        stats={canView ? stats : undefined}
        actions={
          canView && actions ? <div className="hidden gap-3 lg:flex">{actions}</div> : undefined
        }
      />
      <PageContent>
        <ContentCard className="overflow-hidden">
          {canView ? (
            <>
              {toolbar}
              {children}
            </>
          ) : (
            <NoAccess />
          )}
        </ContentCard>
      </PageContent>
    </>
  );
}

/** Tabs on the left, search and filters on the right; stacked on phones. */
export function Toolbar({
  tabs,
  children,
  className,
}: {
  tabs: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between lg:px-5',
        className,
      )}
    >
      {tabs}
      {children ? (
        <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap [&>label]:min-w-[200px] [&>label]:flex-1 lg:[&>label]:w-[220px] lg:[&>label]:flex-none">
          {children}
        </div>
      ) : null}
    </div>
  );
}
