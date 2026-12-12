'use client';

import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { PageContent, PageHeader, type HeaderStat } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';

import { useModerationPermissions } from '../lib/permissions';
import { MODERATION_CRUMB, NoModerationAccess } from './moderation-ui';

/**
 * Header (Moderation / page, title, badge, stats) and the white card holding a
 * list. Phones get a shorter description and no stats. Without moderation.view
 * the card explains why it is empty.
 */
export function ModerationListPage({
  title,
  crumb,
  badge,
  description,
  phoneDescription,
  stats,
  toolbar,
  children,
}: {
  title: string;
  crumb: string;
  badge?: ReactNode;
  description: string;
  phoneDescription?: string;
  stats?: ReadonlyArray<HeaderStat>;
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  const { canView } = useModerationPermissions();
  return (
    <>
      <PageHeader
        title={title}
        badge={canView ? badge : undefined}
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
        breadcrumb={[MODERATION_CRUMB, { label: crumb }]}
        stats={canView ? stats : undefined}
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden">
          {canView ? (
            <>
              {toolbar}
              {children}
            </>
          ) : (
            <NoModerationAccess />
          )}
        </ContentCard>
      </PageContent>
    </>
  );
}

/** The quiet chevron at the end of a row that opens it. */
export function RowChevron() {
  return <ChevronRight aria-hidden className="size-[18px] shrink-0 text-icon" />;
}
