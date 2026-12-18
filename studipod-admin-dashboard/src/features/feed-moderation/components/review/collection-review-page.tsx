'use client';

import { FileText, Film, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button, TextButton, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { STATE_BOX, SettingsCard } from '@/features/email-settings/components/email-ui';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { Pagination } from '@/features/examination-management/components/shared/data-list';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { isApiError } from '@/services/http/api-error';

import { FEED_PAGE_SIZE, type CollectionItem } from '../../api/contract';
import { useCollectionItem } from '../../api/queries';
import {
  COLLECTION_STATUS,
  CONTENT_STATUS,
  formatCount,
  isOverdue,
  plural,
  quoted,
  reportedByLabel,
  showingLabel,
} from '../../lib/format';
import { useFeedPermissions } from '../../lib/permissions';
import { formatFeedWhen, formatFeedWhenInSentence } from '../../lib/time';
import { collectionMenu } from '../collection-actions';
import type { FeedMenuEntry } from '../feed-actions';
import { FeedActionDialog, type ActionDialogSpec } from '../feed-dialogs';
import {
  FEED_AREAS,
  FEED_CRUMB,
  FeedLoadError,
  NoFeedAccess,
  areaCrumb,
  itemHref,
} from '../feed-ui';
import { AuthorCard, HistoryCard } from './review-cards';

type CollectionTab = 'posts' | 'history';

const TABS: ReadonlyArray<{ key: CollectionTab; label: string }> = [
  { key: 'posts', label: 'Posts' },
  { key: 'history', label: 'History' },
];

/** Header actions: every popup in the row menu. */
const headerEntries = (item: CollectionItem, canAct: boolean): FeedMenuEntry[] =>
  collectionMenu(item, { canAct, canManageAccess: false }).filter((entry) => entry.spec);

/** Feed › Collections › one collection: its owner, posts, reports and history. */
export function CollectionReviewPage({ id }: { id: string }) {
  const abilities = useFeedPermissions();
  const query = useCollectionItem(id, abilities.canView);
  const [tab, setTab] = useState<CollectionTab>('posts');
  const [open, setOpen] = useState<{ spec: ActionDialogSpec; id: number } | null>(null);
  const isNotFound = isApiError(query.error) && query.error.status === 404;
  const item = query.data && !isNotFound ? query.data : null;

  const entries = item ? headerEntries(item, abilities.canAct) : [];
  const actions =
    entries.length > 0 ? (
      <>
        {entries.map((entry) => (
          <Button
            key={entry.key}
            variant={entry.tone === 'danger' ? 'danger' : 'secondary'}
            className={entry.tone === 'danger' ? undefined : 'border-transparent'}
            onClick={() => entry.spec && setOpen({ spec: entry.spec, id: Date.now() })}
          >
            <entry.icon aria-hidden className="size-4" />
            {entry.label.replace(' collection', '')}
          </Button>
        ))}
      </>
    ) : null;

  const stats = item
    ? item.report && item.reports > 0
      ? [
          { label: 'Reports', value: formatCount(item.reports) },
          { label: 'First report', value: formatFeedWhen(item.report.firstAt) },
          item.status === 'reported'
            ? {
                label: 'Due',
                value: isOverdue(item) ? 'Overdue' : formatFeedWhen(item.report.dueAt),
              }
            : { label: 'Made', value: formatFeedWhen(item.createdAt) },
        ]
      : [
          { label: 'Reports', value: 'None' },
          { label: 'Made', value: formatFeedWhen(item.createdAt) },
        ]
    : undefined;

  return (
    <>
      <PageHeader
        title={item?.title ?? (query.isPending ? 'Loading…' : 'Feed collection')}
        badge={
          item ? (
            <Badge tone={COLLECTION_STATUS[item.status].tone} showDot>
              {COLLECTION_STATUS[item.status].label}
            </Badge>
          ) : undefined
        }
        description={
          item
            ? `${item.number} on ${item.owner.fullName}’s profile, made ${formatFeedWhenInSentence(item.createdAt)}`
            : undefined
        }
        breadcrumb={[FEED_CRUMB, areaCrumb('collections')]}
        back={{ href: FEED_AREAS.collections.href, label: FEED_AREAS.collections.label }}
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
        ) : query.isPending ? (
          <CollectionSkeleton />
        ) : query.isError && !isNotFound && !query.data ? (
          <section className="rounded-xl bg-surface shadow-elevation-xs">
            <FeedLoadError
              title="We couldn’t load this collection"
              description="Nothing was changed. Try again, and if it keeps happening tell the platform team."
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          </section>
        ) : !item ? (
          <div className={STATE_BOX}>
            <EmptyState
              icon={SearchX}
              title="We couldn’t find this collection"
              description="Its owner may have deleted it, or the link is wrong."
              actions={
                <Link
                  href={FEED_AREAS.collections.href}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  Back to collections
                </Link>
              }
            />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {actions ? (
              <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{actions}</div>
            ) : null}
            <SegmentedTabs label="Collection sections" tabs={TABS} value={tab} onChange={setTab} />
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div key={tab} className="flex min-w-0 flex-col gap-5">
                <AuthorCard model={{ author: item.owner }} index={0} />
                {tab === 'posts' ? <PostsCard item={item} index={1} /> : null}
                {tab === 'history' ? (
                  <HistoryCard model={{ history: item.history }} index={1} />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col gap-5">
                <CollectionReportCard item={item} index={1} />
                <DetailsCard item={item} index={2} />
              </div>
            </div>
          </div>
        )}
      </PageContent>
      {item && open ? (
        <FeedActionDialog key={open.id} spec={open.spec} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

/** The posts and reels in it, in the owner's order, each opening its own page. */
function PostsCard({ item, index }: { item: CollectionItem; index: number }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(item.posts.length / FEED_PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * FEED_PAGE_SIZE;
  const rows = item.posts.slice(start, start + FEED_PAGE_SIZE);
  return (
    <SettingsCard
      index={index}
      title="Posts in this collection"
      subtitle={
        item.posts.length === 0
          ? 'It has no posts or reels right now.'
          : 'In the order the owner chose. Open one to act on it.'
      }
    >
      {rows.length > 0 ? (
        <>
          <ul className="flex flex-col">
            {rows.map((post) => {
              const Icon = post.kind === 'reel' ? Film : FileText;
              const status = CONTENT_STATUS[post.status];
              return (
                <li
                  key={post.id}
                  className="flex gap-3 border-t border-line py-3.5 first:border-t-0 first:pt-0 last:pb-0"
                >
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong"
                  >
                    <Icon className="size-[18px]" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <Link
                        href={itemHref(post.kind === 'reel' ? 'reels' : 'posts', post.id)}
                        className="rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        {post.number}
                      </Link>
                      <Badge tone={status.tone} showDot>
                        {status.label}
                      </Badge>
                    </div>
                    <p className="line-clamp-2 text-body-sm text-fg-secondary">
                      {quoted(post.text)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          {pageCount > 1 ? (
            <Pagination
              page={current}
              pageCount={pageCount}
              onChange={setPage}
              summary={showingLabel(
                start + 1,
                start + rows.length,
                item.posts.length,
                'posts and reels',
              )}
              className="px-0 pb-0 max-md:flex-col max-md:items-start"
            />
          ) : null}
        </>
      ) : null}
    </SettingsCard>
  );
}

/** Why it was reported, how many people (never who), their notes, and who handled it. */
function CollectionReportCard({ item, index }: { item: CollectionItem; index: number }) {
  const [showAllNotes, setShowAllNotes] = useState(false);
  if (!item.report || item.reports === 0) {
    return (
      <SettingsCard index={index} title="Reports" subtitle="No one has reported it.">
        <p className="text-body-sm text-fg-secondary">
          Collections show on profiles at once. Act only when it breaks the feed rules.
        </p>
      </SettingsCard>
    );
  }
  const handled = [...item.history].reverse().find((line) => line.title.includes(' by '));
  const notes = item.report.notes;
  const shown = showAllNotes ? notes : notes.slice(0, 1);
  return (
    <SettingsCard index={index} title="Report">
      <Facts
        rows={[
          { label: 'Reason', value: item.report.reason },
          { label: 'Reported by', value: reportedByLabel(item.reports) },
          {
            label: 'Handled by',
            value:
              item.status === 'reported' || !handled
                ? 'No one yet'
                : handled.title.slice(handled.title.indexOf(' by ') + 4),
          },
        ]}
      />
      {shown.length > 0 ? (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <p className="text-body-sm font-medium text-fg">Notes from the people reporting</p>
          <ul className="flex flex-col gap-1 text-body-sm text-fg-secondary">
            {shown.map((note) => (
              <li key={note}>{quoted(note)}</li>
            ))}
          </ul>
          {!showAllNotes && notes.length > 1 ? (
            <div>
              <TextButton onClick={() => setShowAllNotes(true)} className="text-body-sm">
                Show {formatCount(notes.length - 1)} more
              </TextButton>
            </div>
          ) : null}
        </div>
      ) : null}
    </SettingsCard>
  );
}

function DetailsCard({ item, index }: { item: CollectionItem; index: number }) {
  return (
    <SettingsCard index={index} title="Details">
      <Facts
        rows={[
          { label: 'Number', value: item.number },
          { label: 'Posts', value: plural(item.postCount, 'post') },
          { label: 'Made', value: formatFeedWhen(item.createdAt) },
          { label: 'Last changed', value: formatFeedWhen(item.updatedAt) },
          ...(item.moderation
            ? [
                { label: 'Removed by', value: item.moderation.by },
                { label: 'Removal reason', value: item.moderation.reason },
              ]
            : []),
        ]}
      />
    </SettingsCard>
  );
}

function CollectionSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the collection…
      </p>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-10 w-60 max-w-full rounded-lg" />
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
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm">
          <Skeleton className="h-5 w-24" />
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-4 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
