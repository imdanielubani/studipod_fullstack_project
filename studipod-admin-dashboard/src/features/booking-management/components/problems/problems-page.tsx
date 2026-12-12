'use client';

import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';

import { useDisputes } from '../../api/queries';
import { formatCount } from '../../lib/format';
import { useBookingsPermissions } from '../../lib/permissions';
import { BOOKINGS_CRUMB, NoBookingsAccess } from '../bookings-ui';
import { DisputesPanel } from './disputes-panel';
import { ReliabilityPanel } from './reliability-panel';

type ProblemTab = 'disputes' | 'reliability';

/** Bookings › Problems: disputed no-shows and candidates who keep missing sessions. */
export function ProblemsPage() {
  const { canView, canManage } = useBookingsPermissions();
  const [tab, setTab] = useState<ProblemTab>('disputes');
  // The open count for the tab and header (shares its cache with the Disputes list).
  const open = useDisputes({ status: 'open', page: 1 }, canView);
  const openCount = canView ? open.data?.openCount : undefined;

  return (
    <>
      <PageHeader
        title="Problems"
        description="Sessions that need a decision: no-shows candidates say were unfair, and candidates who keep cancelling late or not turning up."
        breadcrumb={[BOOKINGS_CRUMB, { label: 'Problems' }]}
        stats={
          openCount !== undefined
            ? [{ label: 'Open disputes', value: formatCount(openCount) }]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoBookingsAccess />
        ) : (
          <div className="flex flex-col gap-5">
            {!canManage ? (
              <Alert tone="info" title="You can view problems">
                Resolving disputes and restricting candidates needs the bookings.manage permission.
              </Alert>
            ) : null}
            <div className="rounded-xl border border-line bg-surface p-2 shadow-elevation-sm md:w-fit">
              <SegmentedTabs
                label="Problems"
                tabs={[
                  { key: 'disputes', label: 'Disputes', count: openCount },
                  { key: 'reliability', label: 'Reliability' },
                ]}
                value={tab}
                onChange={setTab}
              />
            </div>
            {tab === 'disputes' ? <DisputesPanel index={0} /> : <ReliabilityPanel index={0} />}
          </div>
        )}
      </PageContent>
    </>
  );
}
