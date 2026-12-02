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
 * that holds the list. Phones get a shorter description and no stats. Without
 * exams.view the card explains why it is empty.
 */
export function CataloguePage({
  title,
  description,
  phoneDescription,
  stats,
  actions,
  toolbar,
  children,
}: {
  title: string;
  description: string;
  /** Shorter description on phones. */
  phoneDescription?: string;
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
        description={
          phoneDescription ? (
            <>
              <span className="max-md:hidden">{description}</span>
              <span className="md:hidden">{phoneDescription}</span>
            </>
          ) : (
            description
          )
        }
        breadcrumb={[{ label: 'Examinations', href: '/examinations' }, { label: title }]}
        stats={canView ? stats : undefined}
        showStatsOnPhone={false}
        actions={canView ? actions : undefined}
        actionsFromDesktop
      />
      {/* Phones: 16px between the header and the card; larger screens overlap the header. */}
      <PageContent className="pt-4 md:pt-0">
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

/**
 * The list card's toolbar. Desktop: tabs on the left, search and filters on
 * the right (the add button lives in the page header). Tablets: tabs across
 * the top, then search, filters and the add button in one row. Phones: the
 * same, with the add button full width underneath.
 */
export function Toolbar({
  tabs,
  children,
  action,
  showActionOnPhone = true,
  className,
}: {
  tabs: ReactNode;
  /** Search field and filter buttons. */
  children?: ReactNode;
  /** Add button for tablets and phones. */
  action?: ReactNode;
  /** Phones leave the add button out while the list loads, fails or is empty. */
  showActionOnPhone?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col px-5 py-4 lg:flex-row lg:items-center lg:justify-between lg:gap-4',
        className,
      )}
    >
      {tabs}
      {children ? (
        <div className="flex min-h-10 w-full items-center gap-2.5 lg:w-auto [&>label]:flex-1 lg:[&>label]:w-[210px] lg:[&>label]:flex-none">
          {children}
          {action ? <div className="flex shrink-0 max-md:hidden lg:hidden">{action}</div> : null}
        </div>
      ) : action ? (
        <div className="flex max-md:hidden lg:hidden">{action}</div>
      ) : null}
      {action && showActionOnPhone ? (
        <div className="flex md:hidden [&>*]:w-full">{action}</div>
      ) : null}
    </div>
  );
}
