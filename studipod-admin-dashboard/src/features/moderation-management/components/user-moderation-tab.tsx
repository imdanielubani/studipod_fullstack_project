'use client';

import { CloudOff, SearchX, ShieldAlert } from 'lucide-react';
import Link from 'next/link';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Facts,
  ProfileCard,
  StateCard,
} from '@/features/user-management/components/profile/profile-ui';
import { isApiError } from '@/services/http/api-error';

import type { UserModeration } from '../api/contract';
import { useUserModeration } from '../api/queries';
import {
  APPEAL_BADGES,
  adminName,
  formatCount,
  formatDay,
  formatWhen,
  reasonLabel,
} from '../lib/format';
import { useModerationPermissions } from '../lib/permissions';
import { CaseStatusBadge, DecisionBadge, caseHref } from './moderation-ui';

/** Users › profile › Moderation: reports about them, decisions and blocks (read only). */
export function UserModerationTab({ userId }: { userId: string }) {
  const { canView } = useModerationPermissions();
  if (!canView) {
    return (
      <StateCard
        icon={ShieldAlert}
        title="You can’t see their reports"
        description="It needs the moderation.view permission. Ask a Super Admin if you need it."
      />
    );
  }
  return <ModerationRecord userId={userId} />;
}

function ModerationRecord({ userId }: { userId: string }) {
  const record = useUserModeration(userId);
  if (record.isPending) return <TabSkeleton />;
  if (record.isError) {
    const reference = isApiError(record.error) ? record.error.requestId : undefined;
    return (
      <StateCard
        icon={CloudOff}
        tone="danger"
        title="We couldn’t load their reports"
        description={
          reference
            ? `Try again. If it keeps happening, quote reference ${reference}.`
            : 'Try again. If it keeps happening, check your connection.'
        }
        actions={
          <Button
            variant="secondary"
            onClick={() => void record.refetch()}
            isLoading={record.isFetching}
            loadingLabel="Trying again…"
          >
            Try again
          </Button>
        }
      />
    );
  }
  const data = record.data;
  if (data.cases.length === 0 && data.decisions.length === 0) {
    return (
      <StateCard
        icon={SearchX}
        title="No reports"
        description={
          data.blocksAgainst > 0
            ? `No one has reported this person. ${formatCount(data.blocksAgainst)} blocked them.`
            : 'No one has reported this person.'
        }
      />
    );
  }
  return <RecordDetails data={data} />;
}

function RecordDetails({ data }: { data: UserModeration }) {
  const open = data.cases.filter((item) => item.status !== 'closed').length;
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {data.restriction ? (
        <Alert
          tone="warning"
          title={`Can’t send messages until ${formatDay(data.restriction.until)}`}
        >
          A moderator restricted their messaging. They can still join booked sessions.
        </Alert>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-6">
        <ProfileCard index={0} title="Record" subtitle="People who reported them aren’t shown.">
          <Facts
            rows={[
              { label: 'Open reports', value: formatCount(open) },
              { label: 'Closed reports', value: formatCount(data.cases.length - open) },
              { label: 'Decisions', value: formatCount(data.decisions.length) },
              { label: 'Blocked by', value: formatCount(data.blocksAgainst) },
              { label: 'Reports they sent', value: formatCount(data.reportsSent) },
            ]}
          />
        </ProfileCard>
        <div className="flex min-w-0 flex-col gap-4 lg:gap-6">
          <ProfileCard index={1} title="Reports about them" subtitle="Newest first.">
            <ul className="flex flex-col divide-y divide-line">
              {data.cases.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      href={caseHref(item.id)}
                      className="truncate text-body-sm font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                    >
                      {item.number}
                    </Link>
                    <p className="truncate text-caption text-fg-secondary">
                      {reasonLabel(item.reason)} · {formatWhen(item.createdAt)}
                    </p>
                  </div>
                  <div className="self-start sm:self-auto">
                    <CaseStatusBadge status={item.status} />
                  </div>
                </li>
              ))}
            </ul>
          </ProfileCard>
          {data.decisions.length > 0 ? (
            <ProfileCard index={2} title="Decisions" subtitle="What moderators decided.">
              <ul className="flex flex-col divide-y divide-line">
                {data.decisions.map((decision) => (
                  <li
                    key={decision.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="text-body-sm font-medium text-fg">
                        {reasonLabel(decision.reasonCategory)}
                      </p>
                      <p className="text-caption text-fg-secondary">
                        {adminName(decision.decidedBy)}, {formatDay(decision.createdAt)}
                        {decision.appeal
                          ? ` · Appeal ${decision.appeal.number}, ${APPEAL_BADGES[decision.appeal.status].label.toLowerCase()}`
                          : ''}
                      </p>
                    </div>
                    <div className="self-start sm:self-auto">
                      <DecisionBadge decision={decision} />
                    </div>
                  </li>
                ))}
              </ul>
            </ProfileCard>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TabSkeleton() {
  return (
    <div
      className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-6"
      aria-busy
    >
      <p role="status" className="sr-only">
        Loading their reports…
      </p>
      {[0, 1].map((key) => (
        <div
          key={key}
          className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
        >
          <Skeleton className="h-5 w-32" />
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-4 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}
