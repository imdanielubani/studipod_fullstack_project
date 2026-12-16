'use client';

import { ArrowDownLeft, ArrowUpRight, CloudOff, Users } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { CollapsibleList } from '@/components/shared/collapsible-list';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Facts, ProfileCard } from '@/features/user-management/components/profile/profile-ui';

import type { UserMatching } from '../api/contract';
import { useUserMatching } from '../api/queries';
import {
  STATUS_LABELS,
  STATUS_TONES,
  VISIBILITY_LABELS,
  formatCount,
  formatDay,
  referenceOf,
} from '../lib/rules';
import { Meter, STATE_BOX } from './matching-ui';

const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;
const yesNo = (value: boolean) => (value ? 'Shown' : 'Hidden');

/** Users › profile › Matching: what this candidate sees and does in Find partners (read only). */
export function UserMatchingTab({ userId }: { userId: string }) {
  const matching = useUserMatching(userId);

  if (matching.isPending) return <MatchingTabSkeleton />;
  if (matching.isError) {
    const reference = referenceOf(matching.error);
    return (
      <div className={STATE_BOX}>
        <EmptyState
          icon={CloudOff}
          tone="danger"
          title="We couldn’t load their matching details"
          description={
            reference
              ? `Try again. If it keeps happening, quote reference ${reference}.`
              : 'Try again. If it keeps happening, check your connection.'
          }
          actions={
            <Button
              variant="secondary"
              onClick={() => void matching.refetch()}
              isLoading={matching.isFetching}
              loadingLabel="Trying again…"
            >
              Try again
            </Button>
          }
        />
      </div>
    );
  }
  return <MatchingDetails data={matching.data} />;
}

function MatchingDetails({ data }: { data: UserMatching }) {
  const { allowance, visibility } = data;
  const isAtLimit = allowance.used >= allowance.limit;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
      <div className="flex flex-col gap-4 lg:gap-6">
        <ProfileCard
          index={0}
          title="Discover visibility"
          subtitle="Who can find them, as they chose in onboarding."
        >
          {visibility ? (
            <div className="flex flex-col gap-4">
              <Facts
                rows={[
                  { label: 'Visible to', value: VISIBILITY_LABELS[visibility.visibility] },
                  { label: 'Profession', value: yesNo(visibility.showProfession) },
                  { label: 'Educational level', value: yesNo(visibility.showEducationLevel) },
                  { label: 'Exam date', value: yesNo(visibility.showExamDate) },
                ]}
              />
              <ExamList exams={data.exams} />
            </div>
          ) : (
            <p className="text-body-sm text-fg-secondary">
              They haven’t finished onboarding, so they don’t appear in Discover yet.
            </p>
          )}
        </ProfileCard>

        <ProfileCard
          index={1}
          title="Requests this week"
          subtitle={`Resets on ${formatDay(allowance.resetsAt)}.`}
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-h3 font-bold text-fg tabular-nums">
                {allowance.used}{' '}
                <span className="text-body-md font-normal text-fg-secondary">
                  of {allowance.limit}
                </span>
              </p>
              {isAtLimit ? <Badge tone="warning">Limit reached</Badge> : null}
            </div>
            <Meter
              value={allowance.limit ? allowance.used / allowance.limit : 0}
              tone={isAtLimit ? 'warning' : 'brand'}
              label={`${allowance.used} of ${allowance.limit} requests used this week`}
            />
          </div>
        </ProfileCard>

        <ProfileCard
          index={2}
          title="Blocks and reports"
          subtitle="Reports are reviewed in Moderation."
        >
          <Facts
            rows={[
              { label: 'People they blocked', value: formatCount(data.blocks.made) },
              { label: 'People who blocked them', value: formatCount(data.blocks.received) },
              { label: 'Reports they sent', value: formatCount(data.reports.made) },
              { label: 'Reports about them', value: formatCount(data.reports.received) },
            ]}
          />
        </ProfileCard>
      </div>

      <div className="flex flex-col gap-4 lg:gap-6">
        <ProfileCard
          index={1}
          title="Partners"
          subtitle={`${formatCount(data.partners.length)} ${data.partners.length === 1 ? 'partner' : 'partners'}`}
        >
          {data.partners.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No partners yet"
              description="Partners appear here once a connection request is accepted."
            />
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {data.partners.map((partner) => (
                <li
                  key={partner.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <Link
                    href={userHref(partner.id)}
                    className="truncate text-body-sm font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    {partner.name}
                  </Link>
                  <span className="shrink-0 text-caption text-fg-secondary">
                    Since {formatDay(partner.since)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ProfileCard>

        <ProfileCard
          index={2}
          title="Recent requests"
          subtitle="The latest 20, sent and received. Notes stay private."
        >
          {data.requests.length === 0 ? (
            <p className="text-body-sm text-fg-secondary">No connection requests yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {data.requests.map((request) => {
                const isSent = request.direction === 'sent';
                const Icon = isSent ? ArrowUpRight : ArrowDownLeft;
                return (
                  <li
                    key={request.id}
                    className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-subtle text-icon">
                      <Icon aria-hidden className="size-4" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <p className="truncate text-body-sm text-fg">
                        <span className="text-fg-secondary">{isSent ? 'To ' : 'From '}</span>
                        <Link
                          href={userHref(request.otherUser.id)}
                          className="font-medium underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                        >
                          {request.otherUser.name}
                        </Link>
                      </p>
                      <p className="text-caption text-fg-secondary tabular-nums">
                        {request.matchPercent}% match · {formatDay(request.createdAt)}
                      </p>
                    </div>
                    <Badge tone={STATUS_TONES[request.status]}>
                      {STATUS_LABELS[request.status]}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </ProfileCard>
      </div>
    </div>
  );
}

/** Their exams (up to 1,000), collapsed when the list is long. */
function ExamList({ exams }: { exams: UserMatching['exams'] }) {
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <p className="text-body-sm text-fg-secondary">
        Exams{exams.length > 0 ? ` (${formatCount(exams.length)})` : ''}
      </p>
      {exams.length === 0 ? (
        <p className="text-body-sm font-medium text-fg">None yet</p>
      ) : (
        <CollapsibleList
          items={exams}
          itemKey={(exam) => exam.id}
          label="Their exams"
          layout="wrap"
          itemClassName="max-w-full"
          renderItem={(exam) => (
            <span className="inline-flex max-w-full rounded-full border border-line bg-canvas px-2.5 py-1 text-caption font-medium text-fg">
              <span className="truncate">{exam.name}</span>
            </span>
          )}
        />
      )}
    </div>
  );
}

function MatchingTabSkeleton() {
  return (
    <div
      className="grid gap-4 lg:grid-cols-2 lg:gap-6"
      aria-busy
      aria-label="Loading matching details"
    >
      {[0, 1].map((key) => (
        <div
          key={key}
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm"
        >
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-56" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-3/4" />
        </div>
      ))}
    </div>
  );
}
