'use client';

import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Eye,
  EyeOff,
  FilePlus2,
  FolderPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ConfirmDialog } from '@/features/examination-management/components/shared/dialogs';
import { SelectField } from '@/features/examination-management/components/shared/controls';
import { Pagination } from '@/features/examination-management/components/shared/data-list';
import { cn } from '@/lib/utils';

import {
  HELP_ICON_LABELS,
  HELP_LIMITS,
  type HelpArticleListItem,
  type HelpOverview,
  type HelpTopicWithArticles,
} from '../api/contract';
import {
  useDeleteTopic,
  useHelpOverview,
  useReorderArticles,
  useReorderTopics,
  useUpdateTopic,
} from '../api/queries';
import {
  ARTICLE_SORTS,
  editedLine,
  feedbackLine,
  moved,
  publishedLine,
  sortArticles,
  type ArticleSort,
} from '../lib/format';
import { useHelpPermissions } from '../lib/permissions';
import { NewArticleDialog, TopicDialog } from './help-dialogs';
import {
  articleHref,
  enter,
  ICON_BUTTON,
  LoadErrorState,
  NoHelpAccess,
  notifyHelpFailure,
  Placeholder,
  StatusBadge,
  SUPPORT_CRUMB,
} from './help-ui';

type Dialog =
  | { kind: 'topic'; topic: HelpTopicWithArticles | null }
  | { kind: 'article'; topicId: string | null }
  | { kind: 'delete'; topic: HelpTopicWithArticles };

function MoveButtons({
  label,
  index,
  count,
  disabled,
  onMove,
}: {
  label: string;
  index: number;
  count: number;
  disabled: boolean;
  onMove: (step: -1 | 1) => void;
}) {
  return (
    <span className="flex gap-1">
      <button
        type="button"
        className={ICON_BUTTON}
        aria-label={`Move ${label} up`}
        disabled={disabled || index === 0}
        onClick={() => onMove(-1)}
      >
        <ArrowUp aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        className={ICON_BUTTON}
        aria-label={`Move ${label} down`}
        disabled={disabled || index === count - 1}
        onClick={() => onMove(1)}
      >
        <ArrowDown aria-hidden className="size-4" />
      </button>
    </span>
  );
}

function ArticleRow({
  article,
  index,
  count,
  canManage,
  isMoving,
  onMove,
}: {
  article: HelpArticleListItem;
  index: number;
  count: number;
  canManage: boolean;
  isMoving: boolean;
  onMove: (step: -1 | 1) => void;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 md:px-5">
      <Link
        href={articleHref(article.id)}
        className="group -my-1 flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 focus-visible:shadow-focus focus-visible:outline-none"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-6">
          <span className="flex min-w-0 flex-col gap-0.5 md:w-[46%]">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-body-md font-semibold text-fg group-hover:text-link">
                {article.title}
              </span>
              <StatusBadge status={article.status} />
              {article.isListed ? null : <Badge tone="neutral">Search only</Badge>}
            </span>
            <span className="text-body-sm text-fg-secondary">{publishedLine(article)}</span>
          </span>
          <span className="flex flex-col gap-0.5 text-body-sm text-fg-secondary md:flex-1">
            <span>{editedLine(article)}</span>
            <span>{feedbackLine(article.feedback)}</span>
          </span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-fg-tertiary transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </Link>
      {canManage ? (
        <MoveButtons
          label={article.title}
          index={index}
          count={count}
          disabled={isMoving}
          onMove={onMove}
        />
      ) : null}
    </li>
  );
}

function TopicCard({
  topic,
  index,
  count,
  canManage,
  isMovingTopics,
  onMoveTopic,
  onOpen,
}: {
  topic: HelpTopicWithArticles;
  index: number;
  count: number;
  canManage: boolean;
  isMovingTopics: boolean;
  onMoveTopic: (step: -1 | 1) => void;
  onOpen: (dialog: Dialog) => void;
}) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<ArticleSort>('order');
  const reorder = useReorderArticles();
  const update = useUpdateTopic();
  const sorted = sortArticles(topic.articles, sort);
  // Moving articles only makes sense in the order candidates see.
  const canMove = canManage && sort === 'order';
  const pageCount = Math.max(1, Math.ceil(sorted.length / HELP_LIMITS.articlesPerPage));
  const current = Math.min(page, pageCount);
  const first = (current - 1) * HELP_LIMITS.articlesPerPage;
  const visible = sorted.slice(first, first + HELP_LIMITS.articlesPerPage);
  const motion = enter(index);
  const headingId = `help-topic-${topic.id}`;

  const moveArticle = (articleIndex: number, step: -1 | 1) => {
    const ids = moved(
      topic.articles.map((article) => article.id),
      articleIndex,
      step,
    );
    reorder.mutate(
      { topicId: topic.id, ids },
      { onError: (error) => notifyHelpFailure('We couldn’t move the article', error) },
    );
  };

  const toggleVisible = () =>
    update.mutate(
      { id: topic.id, changes: { visible: !topic.visible } },
      {
        onSuccess: () =>
          notify.success({
            title: topic.visible ? `${topic.title} is hidden` : `${topic.title} is shown`,
            description: topic.visible
              ? 'Candidates no longer see this topic or its articles.'
              : 'Candidates see its published articles again.',
          }),
        onError: (error) => notifyHelpFailure('We couldn’t change the topic', error),
      },
    );

  return (
    <section
      aria-labelledby={headingId}
      style={motion.style}
      className={cn(
        'overflow-hidden rounded-xl border border-line bg-surface shadow-elevation-sm',
        motion.className,
      )}
    >
      <header className="flex flex-col gap-3 border-b border-line px-4 py-4 md:flex-row md:items-start md:px-5">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="text-h4 font-semibold text-fg">
              {topic.title}
            </h2>
            {topic.visible ? null : <Badge tone="warning">Hidden from candidates</Badge>}
          </span>
          <p className="text-body-sm text-fg-secondary">
            {[
              topic.description,
              `Icon: ${HELP_ICON_LABELS[topic.icon] ?? topic.icon}`,
              `${topic.publishedCount} of ${topic.articleCount} published`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <MoveButtons
              label={topic.title}
              index={index}
              count={count}
              disabled={isMovingTopics}
              onMove={onMoveTopic}
            />
            <Button variant="secondary" onClick={() => onOpen({ kind: 'topic', topic })}>
              <Pencil aria-hidden className="size-4" />
              Edit
            </Button>
            <Button variant="secondary" onClick={toggleVisible} isLoading={update.isPending}>
              {topic.visible ? (
                <EyeOff aria-hidden className="size-4" />
              ) : (
                <Eye aria-hidden className="size-4" />
              )}
              {topic.visible ? 'Hide' : 'Show'}
            </Button>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label={`Delete ${topic.title}`}
              onClick={() => onOpen({ kind: 'delete', topic })}
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </div>
        ) : null}
      </header>
      {topic.articles.length === 0 ? (
        <div className="flex flex-col items-start gap-3 px-4 py-5 md:px-5">
          <p className="text-body-sm text-fg-secondary">No articles in this topic yet.</p>
          {canManage ? (
            <Button
              variant="secondary"
              onClick={() => onOpen({ kind: 'article', topicId: topic.id })}
            >
              <FilePlus2 aria-hidden className="size-4" />
              New article here
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          {topic.articles.length > 1 ? (
            <div className="flex flex-col gap-1 border-b border-line px-4 py-3 md:flex-row md:items-end md:gap-4 md:px-5">
              <SelectField
                label="Sort articles"
                options={ARTICLE_SORTS}
                value={sort}
                onChange={(next) => {
                  setSort(next as ArticleSort);
                  setPage(1);
                }}
                className="md:w-64"
              />
              {canManage && !canMove ? (
                <p className="text-body-sm text-fg-secondary md:pb-2.5">
                  Choose Order candidates see to move articles.
                </p>
              ) : null}
            </div>
          ) : null}
          <ul className="divide-y divide-line" aria-busy={reorder.isPending}>
            {visible.map((article, offset) => (
              <ArticleRow
                key={article.id}
                article={article}
                index={first + offset}
                count={topic.articles.length}
                canManage={canMove}
                isMoving={reorder.isPending}
                onMove={(step) => moveArticle(first + offset, step)}
              />
            ))}
          </ul>
          {pageCount > 1 ? (
            <Pagination
              page={current}
              pageCount={pageCount}
              onChange={setPage}
              summary={`Articles ${first + 1} to ${first + visible.length} of ${topic.articles.length}`}
              className="border-t border-line max-md:flex-col max-md:items-start"
            />
          ) : null}
        </>
      )}
    </section>
  );
}

function OverviewPlaceholder() {
  return (
    <div className="flex flex-col gap-5" aria-busy>
      <span className="sr-only">Loading the Help centre…</span>
      {[0, 1].map((card) => (
        <div
          key={card}
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5"
        >
          <Placeholder className="h-5 w-48" />
          <Placeholder className="h-3 w-72 max-w-full" />
          <Placeholder className="h-10 w-full" />
          <Placeholder className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

/** The share of "yes" across every article, or a dash before anyone answers. */
function overallHelpful(articles: readonly HelpArticleListItem[]): string {
  const yes = articles.reduce((sum, article) => sum + article.feedback.helpful, 0);
  const total = articles.reduce((sum, article) => sum + article.feedback.total, 0);
  return total === 0 ? '–' : `${Math.round((yes / total) * 100)}%`;
}

function stats(data: HelpOverview | undefined) {
  if (!data) return undefined;
  const articles = data.topics.flatMap((topic) => topic.articles);
  return [
    { label: 'Topics', value: String(data.topics.length) },
    { label: 'Articles', value: String(articles.length) },
    {
      label: 'Not live yet',
      value: String(articles.filter((article) => article.status !== 'published').length),
    },
    { label: 'Found helpful', value: overallHelpful(articles) },
  ];
}

/**
 * Support › Help centre: the topics candidates see in Help & support, each with its articles,
 * their status and who edited them. Topics and articles move with up and down buttons.
 */
export function HelpCentrePage() {
  const { canView, canManage } = useHelpPermissions();
  const overview = useHelpOverview();
  const reorderTopics = useReorderTopics();
  const removeTopic = useDeleteTopic();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const topics = overview.data?.topics ?? [];

  const moveTopic = (index: number, step: -1 | 1) =>
    reorderTopics.mutate(
      moved(
        topics.map((topic) => topic.id),
        index,
        step,
      ),
      { onError: (error) => notifyHelpFailure('We couldn’t move the topic', error) },
    );

  const deleteTopic = (topic: HelpTopicWithArticles) =>
    removeTopic.mutate(topic.id, {
      onSuccess: () => {
        setDialog(null);
        notify.success({ title: `${topic.title} deleted` });
      },
      onError: (error) => {
        setDialog(null);
        notifyHelpFailure('We couldn’t delete the topic', error);
      },
    });

  return (
    <>
      <PageHeader
        title="Help centre"
        description="The topics and articles candidates read in Help & support. Edit an article as a draft, then publish it to make it live."
        breadcrumb={[SUPPORT_CRUMB, { label: 'Help centre' }]}
        stats={canView ? stats(overview.data) : undefined}
        showStatsOnPhone={false}
        actions={
          canView && canManage && overview.data ? (
            <>
              <Button variant="secondary" onClick={() => setDialog({ kind: 'topic', topic: null })}>
                <FolderPlus aria-hidden className="size-4" />
                New topic
              </Button>
              <Button
                onClick={() => setDialog({ kind: 'article', topicId: null })}
                disabled={topics.length === 0}
              >
                <FilePlus2 aria-hidden className="size-4" />
                New article
              </Button>
            </>
          ) : undefined
        }
      />
      <PageContent>
        {!canView ? (
          <NoHelpAccess />
        ) : overview.isError ? (
          <LoadErrorState
            title="We couldn’t load the Help centre"
            error={overview.error}
            onRetry={() => void overview.refetch()}
            isRetrying={overview.isFetching}
          />
        ) : !overview.data ? (
          <OverviewPlaceholder />
        ) : topics.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-6 text-body-md text-fg-secondary">
            No topics yet. Add a topic, then write its first article.
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {topics.map((topic, index) => (
              <TopicCard
                key={topic.id}
                topic={topic}
                index={index}
                count={topics.length}
                canManage={canManage}
                isMovingTopics={reorderTopics.isPending}
                onMoveTopic={(step) => moveTopic(index, step)}
                onOpen={setDialog}
              />
            ))}
          </div>
        )}
      </PageContent>

      {dialog?.kind === 'topic' ? (
        <TopicDialog
          topic={dialog.topic}
          icons={overview.data?.icons ?? Object.keys(HELP_ICON_LABELS)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'article' ? (
        <NewArticleDialog
          topics={topics}
          defaultTopicId={dialog.topicId}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'delete' ? (
        <ConfirmDialog
          open
          onClose={() => setDialog(null)}
          onConfirm={() => deleteTopic(dialog.topic)}
          isPending={removeTopic.isPending}
          icon={Trash2}
          tone="danger"
          isDestructive
          title={`Delete ${dialog.topic.title}?`}
          description={
            dialog.topic.articleCount > 0
              ? 'This topic still has articles. Move them to another topic or delete them first.'
              : 'Candidates won’t see it any more. This can’t be undone.'
          }
          confirmLabel="Delete topic"
          pendingLabel="Deleting…"
        />
      ) : null}
    </>
  );
}
