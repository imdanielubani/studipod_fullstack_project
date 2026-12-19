'use client';

import { SearchX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button, TextButton, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { STATE_BOX, SettingsCard } from '@/features/email-settings/components/email-ui';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { isApiError } from '@/services/http/api-error';

import type { StoryItem } from '../../api/contract';
import { useStoryItem } from '../../api/queries';
import {
  STORY_STATUS,
  formatCount,
  plural,
  quoted,
  reportedByLabel,
  storyKindLine,
  storyTitle,
} from '../../lib/format';
import { useFeedPermissions } from '../../lib/permissions';
import { formatFeedWhen, formatFeedWhenInSentence } from '../../lib/time';
import type { FeedMenuEntry } from '../feed-actions';
import { FeedActionDialog, type ActionDialogSpec } from '../feed-dialogs';
import { FEED_AREAS, FEED_CRUMB, FeedLoadError, NoFeedAccess, areaCrumb } from '../feed-ui';
import { hasRunOut, storyMenu } from '../story-actions';
import { StoryMedia } from './feed-media-view';
import { AuthorCard, HistoryCard } from './review-cards';

type StoryTab = 'story' | 'history';

const TABS: ReadonlyArray<{ key: StoryTab; label: string }> = [
  { key: 'story', label: 'Story' },
  { key: 'history', label: 'History' },
];

/** Header actions: every popup in the row menu. */
const headerEntries = (item: StoryItem, canAct: boolean): FeedMenuEntry[] =>
  storyMenu(item, { canAct, canManageAccess: false }).filter((entry) => entry.spec);

function headerStats(item: StoryItem) {
  if (item.report && item.reports > 0) {
    return [
      { label: 'Reports', value: formatCount(item.reports) },
      { label: 'First report', value: formatFeedWhen(item.report.firstAt) },
      item.status === 'reported'
        ? {
            label: 'Due',
            value: item.isOverdue ? 'Overdue' : formatFeedWhen(item.report.dueAt),
          }
        : { label: 'Views', value: formatCount(item.viewCount) },
    ];
  }
  return [
    { label: 'Reports', value: 'None' },
    { label: 'Views', value: formatCount(item.viewCount) },
  ];
}

/** Feed › Stories › one story: the photo or video, its owner, reports and history. */
export function StoryReviewPage({ id }: { id: string }) {
  const abilities = useFeedPermissions();
  const query = useStoryItem(id, abilities.canView);
  const [tab, setTab] = useState<StoryTab>('story');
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
            {entry.label.replace(' story', '')}
          </Button>
        ))}
      </>
    ) : null;

  return (
    <>
      <PageHeader
        title={item ? storyTitle(item) : query.isPending ? 'Loading…' : 'Feed story'}
        badge={
          item ? (
            <Badge tone={STORY_STATUS[item.status].tone} showDot>
              {STORY_STATUS[item.status].label}
            </Badge>
          ) : undefined
        }
        description={
          item
            ? `${item.number} by ${item.owner.fullName}, shared ${formatFeedWhenInSentence(item.createdAt)}`
            : undefined
        }
        breadcrumb={[FEED_CRUMB, areaCrumb('stories')]}
        back={{ href: FEED_AREAS.stories.href, label: FEED_AREAS.stories.label }}
        stats={item ? headerStats(item) : undefined}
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
          <StorySkeleton />
        ) : query.isError && !isNotFound && !query.data ? (
          <section className="rounded-xl bg-surface shadow-elevation-xs">
            <FeedLoadError
              title="We couldn’t load this story"
              description="Nothing was changed. Try again, and if it keeps happening tell the platform team."
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          </section>
        ) : !item ? (
          <div className={STATE_BOX}>
            <EmptyState
              icon={SearchX}
              title="We couldn’t find this story"
              description="It may have been deleted after it ran out, or the link is wrong."
              actions={
                <Link
                  href={FEED_AREAS.stories.href}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  Back to stories
                </Link>
              }
            />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {actions ? (
              <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{actions}</div>
            ) : null}
            <SegmentedTabs label="Story sections" tabs={TABS} value={tab} onChange={setTab} />
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div key={tab} className="flex min-w-0 flex-col gap-5">
                {tab === 'story' ? <StoryCard item={item} index={0} /> : null}
                <AuthorCard model={{ author: item.owner }} index={1} />
                {tab === 'history' ? (
                  <HistoryCard model={{ history: item.history }} index={2} />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col gap-5">
                <StoryReportCard item={item} index={1} />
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

/** The photo or video with its words, as the owner's study partners see it. */
function StoryCard({ item, index }: { item: StoryItem; index: number }) {
  const text = item.text.trim();
  return (
    <SettingsCard
      index={index}
      title="Story"
      subtitle={`${storyKindLine(item)}, shown only to ${item.owner.fullName}’s study partners`}
    >
      <StoryMedia kind={item.kind} url={item.url} posterUrl={item.posterUrl} />
      <p className="text-body-sm text-fg-secondary">
        {text ? quoted(text) : 'The owner added no words.'}
      </p>
    </SettingsCard>
  );
}

/** Why it was reported, how many people (never who), their notes, and who handled it. */
function StoryReportCard({ item, index }: { item: StoryItem; index: number }) {
  const [showAllNotes, setShowAllNotes] = useState(false);
  if (!item.report || item.reports === 0) {
    return (
      <SettingsCard index={index} title="Reports" subtitle="No one has reported it.">
        <p className="text-body-sm text-fg-secondary">
          Stories go live at once, with no approval. Act only when one breaks the feed rules.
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

function DetailsCard({ item, index }: { item: StoryItem; index: number }) {
  const isOver = hasRunOut(item);
  return (
    <SettingsCard
      index={index}
      title="Details"
      subtitle={
        isOver
          ? 'Its 24 hours are over, so nobody sees it. It stays here while reports wait, up to 7 days, then it is deleted.'
          : undefined
      }
    >
      <Facts
        rows={[
          { label: 'Number', value: item.number },
          { label: 'Kind', value: storyKindLine(item) },
          { label: 'Views', value: `${plural(item.viewCount, 'study partner')} opened it` },
          { label: 'Shared', value: formatFeedWhen(item.createdAt) },
          { label: isOver ? 'Ran out' : 'Runs out', value: formatFeedWhen(item.expiresAt) },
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

function StorySkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the story…
      </p>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-10 w-60 max-w-full rounded-lg" />
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="aspect-[9/16] w-full max-w-[280px] rounded-lg" />
          <Skeleton className="h-4 w-full" />
        </div>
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
