'use client';

import { Flag, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { STATE_BOX } from '@/features/email-settings/components/email-ui';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';

import { isApiError } from '@/services/http/api-error';

import { useCommentItem, useContentItem, usePhotoItem } from '../../api/queries';
import { formatCount, isOverdue } from '../../lib/format';
import { useFeedPermissions } from '../../lib/permissions';
import { formatFeedWhen } from '../../lib/time';
import type { FeedMenuEntry } from '../feed-actions';
import { FeedActionDialog, type ActionDialogSpec } from '../feed-dialogs';
import {
  FEED_AREAS,
  FEED_CRUMB,
  FeedLoadError,
  NoFeedAccess,
  areaCrumb,
  type ReviewArea,
} from '../feed-ui';
import { DecideDialog } from './decide-dialog';
import {
  AuthorCard,
  DecisionCard,
  EscalationCard,
  EvidenceCard,
  FeedPreviewDialog,
  HistoryCard,
  ProgressCard,
  ReportCard,
} from './review-cards';
import { reviewModel, type ReviewItem, type ReviewModel } from './review-model';

type ReviewTab = 'evidence' | 'decision' | 'escalation' | 'history';
type Open =
  | { kind: 'spec'; spec: ActionDialogSpec; id: number }
  | { kind: 'decide' }
  | { kind: 'preview' }
  | null;

const TABS: ReadonlyArray<{ key: ReviewTab; label: string }> = [
  { key: 'evidence', label: 'Evidence' },
  { key: 'decision', label: 'Decision' },
  { key: 'escalation', label: 'Escalation' },
  { key: 'history', label: 'History' },
];

const NOUNS: Record<ReviewArea, string> = {
  posts: 'post',
  reels: 'reel',
  comments: 'comment',
  photos: 'photo',
};

/** Actions offered in the header: everything in the row menu that opens a popup, except pausing. */
function headerEntries(model: ReviewModel): FeedMenuEntry[] {
  const withPopup = model.menu.filter((entry) => entry.spec && entry.key !== 'pause');
  if (model.status !== 'reported')
    return withPopup.filter((entry) => entry.key !== 'commentsOff' && entry.key !== 'commentsOn');
  const quick = withPopup.find((entry) => entry.key === model.quickKey);
  return quick ? [quick] : [];
}

/** One item from its endpoint; "not found" is a page of its own, not an error. */
function useReviewItem(area: ReviewArea, id: string, enabled: boolean) {
  const isContent = area === 'posts' || area === 'reels';
  const content = useContentItem(id, area === 'reels' ? 'reel' : 'post', enabled && isContent);
  const comment = useCommentItem(id, enabled && area === 'comments');
  const photo = usePhotoItem(id, enabled && area === 'photos');
  const query = isContent ? content : area === 'comments' ? comment : photo;
  const data: ReviewItem | undefined =
    area === 'posts' || area === 'reels'
      ? content.data && { area, item: content.data }
      : area === 'comments'
        ? comment.data && { area, item: comment.data }
        : photo.data && { area, item: photo.data };
  const isNotFound = isApiError(query.error) && query.error.status === 404;
  return {
    data,
    isPending: query.isPending,
    isError: query.isError,
    isNotFound,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}

/** Feed › Posts › one post (and the same for reels, comments and photos). */
export function ReviewPage({ area, id }: { area: ReviewArea; id: string }) {
  const abilities = useFeedPermissions();
  const feed = useReviewItem(area, id, abilities.canView);
  const [tab, setTab] = useState<ReviewTab>('evidence');
  const [open, setOpen] = useState<Open>(null);
  const noun = NOUNS[area];
  const model = feed.data && !feed.isNotFound ? reviewModel(feed.data, abilities) : null;
  const canDecide = Boolean(model && abilities.canAct && model.status === 'reported');
  const openDecide = () => setOpen({ kind: 'decide' });

  const entries = model ? headerEntries(model) : [];
  const actions =
    model && (entries.length > 0 || canDecide) ? (
      <>
        {entries.map((entry) => (
          <Button
            key={entry.key}
            variant="secondary"
            className="border-transparent"
            onClick={() =>
              entry.spec && setOpen({ kind: 'spec', spec: entry.spec, id: Date.now() })
            }
          >
            <entry.icon aria-hidden className="size-4" />
            {entry.key === 'hide' ? `Hide ${noun}` : entry.label}
          </Button>
        ))}
        {canDecide ? (
          <Button variant="secondary" className="border-transparent" onClick={openDecide}>
            <Flag aria-hidden className="size-4" />
            Decide
          </Button>
        ) : null}
      </>
    ) : null;

  const reported = model?.report && model.reports > 0 ? model.report : null;
  const stats = model
    ? reported
      ? [
          { label: 'Reports', value: formatCount(model.reports) },
          { label: 'First report', value: formatFeedWhen(reported.firstAt) },
          model.status === 'reported'
            ? { label: 'Due', value: isOverdue(model) ? 'Overdue' : formatFeedWhen(reported.dueAt) }
            : { label: 'Posted', value: formatFeedWhen(model.postedAt) },
        ]
      : [
          { label: 'Reports', value: 'None' },
          { label: 'Posted', value: formatFeedWhen(model.postedAt) },
        ]
    : undefined;

  return (
    <>
      <PageHeader
        title={model?.number ?? (feed.isPending ? 'Loading…' : `Feed ${noun}`)}
        badge={
          model ? (
            <Badge tone={model.badge.tone} showDot>
              {model.badge.label}
            </Badge>
          ) : undefined
        }
        description={model?.subtitle}
        breadcrumb={[FEED_CRUMB, areaCrumb(area)]}
        back={{ href: FEED_AREAS[area].href, label: FEED_AREAS[area].label }}
        stats={stats}
        showStatsOnPhone={false}
        actions={actions}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!abilities.canView ? (
          <section className="rounded-xl bg-surface shadow-elevation-xs">
            <NoFeedAccess />
          </section>
        ) : feed.isPending ? (
          <ReviewSkeleton noun={noun} />
        ) : feed.isError && !feed.isNotFound && !feed.data ? (
          <section className="rounded-xl bg-surface shadow-elevation-xs">
            <FeedLoadError
              title={`We couldn’t load this ${noun}`}
              description="Nothing was changed. Try again, and if it keeps happening tell the platform team."
              onRetry={() => void feed.refetch()}
              isRetrying={feed.isFetching}
            />
          </section>
        ) : !model ? (
          <div className={STATE_BOX}>
            <EmptyState
              icon={SearchX}
              title={`We couldn’t find this ${noun}`}
              description="It may have been deleted by its author, or the link is wrong."
              actions={
                <Link
                  href={FEED_AREAS[area].href}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  Back to {FEED_AREAS[area].label.toLowerCase()}
                </Link>
              }
            />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {actions ? (
              <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{actions}</div>
            ) : null}
            <SegmentedTabs label={`${noun} sections`} tabs={TABS} value={tab} onChange={setTab} />
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div key={tab} className="flex min-w-0 flex-col gap-5">
                <AuthorCard model={model} index={0} />
                {tab === 'evidence' ? (
                  <EvidenceCard
                    model={model}
                    index={1}
                    onPreview={() => setOpen({ kind: 'preview' })}
                  />
                ) : null}
                {tab === 'decision' ? (
                  <DecisionCard model={model} index={1} onDecide={canDecide ? openDecide : null} />
                ) : null}
                {tab === 'escalation' ? <EscalationCard model={model} index={1} /> : null}
                {tab === 'history' ? <HistoryCard model={model} index={1} /> : null}
              </div>
              <div className="flex min-w-0 flex-col gap-5">
                <ReportCard model={model} index={1} />
                {model.reports > 0 ? <ProgressCard model={model} index={2} /> : null}
              </div>
            </div>
          </div>
        )}
      </PageContent>

      {model && open?.kind === 'spec' ? (
        <FeedActionDialog key={open.id} spec={open.spec} onClose={() => setOpen(null)} />
      ) : null}
      {model && open?.kind === 'decide' ? (
        <DecideDialog model={model} onClose={() => setOpen(null)} />
      ) : null}
      {model && open?.kind === 'preview' ? (
        <FeedPreviewDialog model={model} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

function ReviewSkeleton({ noun }: { noun: string }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the {noun}…
      </p>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-10 w-80 max-w-full rounded-lg" />
        {[0, 1].map((key) => (
          <div
            key={key}
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
          >
            <Skeleton className="h-5 w-40" />
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-5">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
          >
            <Skeleton className="h-5 w-24" />
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
