'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { HELP_LIMITS, type HelpTopic, type HelpTopicRef } from '@/features/help/api';
import { useHelpArticle, useHelpSearch, useHelpTopics } from '@/features/help/hooks/use-help';
import {
  helpArticleHref,
  helpTopicHref,
  lastUpdatedDay,
  topicIcon,
} from '@/features/help/lib/help-format';
import { LegalMarkdown } from '@/features/legal/components/legal-markdown';
import { ApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { HELP_ROOT } from '../../lib/sections';
import { ListCard, ListRow, Overline, PhoneTitle, useAccountSummary } from '../settings-frame';
import { ArticleLink, HelpSearch, StillStuck, TOUR_HREF } from './help-parts';

const ROW_LINK =
  'flex items-center gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-canvas focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.35)] focus-visible:outline-none';

const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

/** Lines that keep the content's place while it loads. */
function Loading({ label, lines = 3 }: { label: string; lines?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, line) => (
        <span key={line} aria-hidden className="h-4 rounded bg-canvas last:w-2/3" />
      ))}
    </div>
  );
}

/** Loading failed: say so, with Try again. */
function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Help');
  return (
    <Alert
      tone="danger"
      title={t('loadFailedTitle')}
      actions={
        <AlertAction icon="refresh" onClick={onRetry}>
          {t('retry')}
        </AlertAction>
      }
    >
      {t('loadFailedBody')}
    </Alert>
  );
}

function NotAvailable({ title, body }: { title: string; body: string }) {
  const t = useTranslations('Help');
  return (
    <Alert
      tone="info"
      title={title}
      actions={<AlertAction href={HELP_ROOT}>{t('home')}</AlertAction>}
    >
      {body}
    </Alert>
  );
}

/**
 * Help & support (design "Help — help centre"): search, the tour, every topic with its
 * articles, and Contact support. Phones list the topics as rows that open their articles.
 * With `?q=` the topics give way to the search results. The articles are the ones the
 * support team publishes from Support › Help centre in the admin console.
 */
export function HelpHome({ query }: { query: string }) {
  const t = useTranslations('Help');
  const summary = useAccountSummary();

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PhoneTitle title={t('title')} backHref={SHELL_ROUTES.home} hasTabBar />
      <h2 className="text-h3 font-semibold text-fg max-md:sr-only">
        {summary.firstName ? t('greeting', { name: summary.firstName }) : t('greetingNoName')}
      </h2>
      {/* Keyed so going Back to another query shows that query in the field. */}
      <HelpSearch key={query} initialQuery={query} />

      {query ? (
        <SearchResults query={query} />
      ) : (
        <>
          <TourCard />
          <Topics />
        </>
      )}

      <StillStuck />
    </div>
  );
}

function TourCard() {
  const t = useTranslations('Help');
  return (
    <section className="flex animate-enter items-center gap-4 rounded-2xl border border-line-brand bg-brand-soft p-5 max-md:hidden">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-icon-brand">
        <ShellIcon name="sparkle" size={20} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="text-h4 font-semibold text-fg">{t('tourTitle')}</h2>
        <p className="text-body-sm text-fg-secondary">{t('tourBody')}</p>
      </div>
      <Link href={TOUR_HREF} className={buttonVariants({ size: 'md' })}>
        {t('tourStart')}
      </Link>
    </section>
  );
}

function Topics() {
  const t = useTranslations('Help');
  const topics = useHelpTopics();

  if (topics.isError) return <LoadFailed onRetry={() => void topics.refetch()} />;
  if (!topics.data) return <Loading label={t('loading')} lines={4} />;
  if (topics.data.length === 0) {
    return (
      <div className="flex animate-enter flex-col items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-10 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-subtle text-icon">
          <ShellIcon name="book" size={22} />
        </span>
        <p className="text-body-md font-semibold text-fg">{t('emptyTitle')}</p>
        <p className="max-w-[340px] text-body-sm text-fg-secondary">{t('emptyBody')}</p>
      </div>
    );
  }
  return (
    <>
      <PhoneTopics topics={topics.data} />
      <TopicGrid topics={topics.data} />
    </>
  );
}

function PhoneTopics({ topics }: { topics: readonly HelpTopic[] }) {
  const t = useTranslations('Help');
  return (
    <nav aria-label={t('topicsLabel')} className="md:hidden">
      <ListCard className="enter-stagger">
        <li>
          <ListRow
            href={TOUR_HREF}
            icon="sparkle"
            iconClassName="text-icon-brand"
            label={t('tourRow')}
          />
        </li>
        {topics.map((topic) => (
          <li key={topic.key} className="border-t border-line">
            <ListRow
              href={helpTopicHref(topic.key)}
              icon={topicIcon(topic.icon)}
              label={topic.title}
            />
          </li>
        ))}
      </ListCard>
    </nav>
  );
}

function TopicGrid({ topics }: { topics: readonly HelpTopic[] }) {
  return (
    <div className="grid enter-stagger grid-cols-1 gap-4 max-md:hidden @2xl:grid-cols-2">
      {topics.map((topic) => (
        <section
          key={topic.key}
          aria-labelledby={`help-topic-${topic.key}`}
          className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5"
        >
          <h2
            id={`help-topic-${topic.key}`}
            className="flex items-center gap-2 text-h4 font-semibold text-fg"
          >
            <ShellIcon name={topicIcon(topic.icon)} size={18} className="text-icon-strong" />
            {topic.title}
          </h2>
          <ul className="flex flex-col">
            {topic.articles
              .filter((article) => article.isListed)
              .map((article) => (
                <li key={article.slug}>
                  <ArticleLink slug={article.slug} title={article.title} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function SearchResults({ query }: { query: string }) {
  const t = useTranslations('Help');
  const search = useHelpSearch(query);
  const titleId = useId();

  if (query.trim().length < HELP_LIMITS.searchMin) {
    return (
      <p role="status" className="text-body-sm text-fg-secondary">
        {t('searchShort')}
      </p>
    );
  }
  if (search.isError) return <LoadFailed onRetry={() => void search.refetch()} />;
  if (!search.data) return <Loading label={t('searching')} />;

  const { items, total } = search.data;
  if (items.length === 0) {
    return (
      <div
        role="status"
        className="flex animate-enter flex-col items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-10 text-center"
      >
        <span className="grid size-12 place-items-center rounded-full bg-subtle text-icon">
          <ShellIcon name="search" size={22} />
        </span>
        <p className="text-body-md font-semibold text-fg">{t('noResultsTitle', { query })}</p>
        <p className="max-w-[340px] text-body-sm text-fg-secondary">{t('noResultsBody')}</p>
      </div>
    );
  }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <div role="status">
        <Overline id={titleId}>{t('results', { count: total })}</Overline>
      </div>
      <ul className="flex enter-stagger flex-col overflow-hidden rounded-2xl border border-line bg-surface">
        {items.map((hit) => (
          <li key={hit.slug} className="border-line not-first:border-t">
            <Link href={helpArticleHref(hit.slug)} className={cn(ROW_LINK, 'md:px-5')}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body-md font-medium text-fg">{hit.title}</span>
                <span className="truncate text-body-sm text-fg-secondary">
                  {t('resultMeta', { topic: hit.topic.title, summary: hit.summary })}
                </span>
              </span>
              <ShellIcon name="chev-right" size={18} className="text-icon" />
            </Link>
          </li>
        ))}
      </ul>
      {total > items.length ? (
        <p className="text-body-sm text-fg-secondary">
          {t('resultsShown', { shown: items.length, count: total })}
        </p>
      ) : null}
    </section>
  );
}

/** `/help/topics/<topic>`: a topic's articles (phones reach articles this way). */
export function HelpTopicView({ topicKey }: { topicKey: string }) {
  const t = useTranslations('Help');
  const topics = useHelpTopics();
  const topic = topics.data?.find((item) => item.key === topicKey);
  const titleId = useId();

  if (!topic) {
    return (
      <div className="flex flex-col gap-4">
        <PhoneTitle title={t('title')} backHref={HELP_ROOT} />
        {topics.isError ? (
          <LoadFailed onRetry={() => void topics.refetch()} />
        ) : topics.data ? (
          <NotAvailable title={t('topicNotFoundTitle')} body={t('topicNotFoundBody')} />
        ) : (
          <Loading label={t('loading')} />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PhoneTitle title={topic.title} backHref={HELP_ROOT} />
      <HelpBreadcrumb current={topic.title} />
      <section aria-labelledby={titleId} className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg max-md:sr-only">
          {topic.title}
        </h2>
        {topic.description ? (
          <p className="text-body-sm text-fg-secondary max-md:hidden">{topic.description}</p>
        ) : null}
        <ul className="flex enter-stagger flex-col overflow-hidden rounded-2xl border border-line bg-surface">
          {topic.articles.map((article) => (
            <li key={article.slug} className="border-line not-first:border-t">
              <Link href={helpArticleHref(article.slug)} className={ROW_LINK}>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body-md font-medium text-fg">{article.title}</span>
                  <span className="text-body-sm text-fg-secondary">{article.summary}</span>
                </span>
                <ShellIcon name="chev-right" size={18} className="text-icon" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function HelpBreadcrumb({ current, topic }: { current: string; topic?: HelpTopicRef }) {
  const t = useTranslations('Help');
  return (
    <nav aria-label={t('breadcrumb')} className="max-md:hidden">
      <ol className="flex flex-wrap items-center gap-1.5 text-body-sm text-fg-secondary">
        <li>
          <Link href={HELP_ROOT} className="hover:text-fg hover:underline">
            {t('home')}
          </Link>
        </li>
        <li aria-hidden>/</li>
        {topic ? (
          <>
            <li>
              <Link href={helpTopicHref(topic.key)} className="hover:text-fg hover:underline">
                {topic.title}
              </Link>
            </li>
            <li aria-hidden>/</li>
          </>
        ) : null}
        <li aria-current="page" className="text-fg">
          {current}
        </li>
      </ol>
    </nav>
  );
}

/**
 * `/help/articles/<article>` (design "Help — article"): topic, title, when it was updated,
 * its text, Was this helpful? and the related articles.
 */
export function HelpArticleView({ slug }: { slug: string }) {
  const t = useTranslations('Help');
  const query = useHelpArticle(slug);
  const article = query.data;
  const [vote, setVote] = useState<'yes' | 'no' | null>(null);
  const titleId = useId();

  if (!article) {
    return (
      <div className="flex flex-col gap-4">
        <PhoneTitle title={t('title')} backHref={HELP_ROOT} />
        {query.isError ? (
          isNotFound(query.error) ? (
            <NotAvailable title={t('articleNotFoundTitle')} body={t('articleNotFoundBody')} />
          ) : (
            <LoadFailed onRetry={() => void query.refetch()} />
          )
        ) : (
          <Loading label={t('loading')} lines={5} />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PhoneTitle title={article.topic.title} backHref={helpTopicHref(article.topic.key)} />
      <HelpBreadcrumb current={article.title} topic={article.topic} />
      <article
        aria-labelledby={titleId}
        className="flex animate-enter flex-col gap-5 rounded-2xl border border-line bg-surface p-4 md:p-6"
      >
        <header className="flex flex-col gap-1">
          <p className="text-body-sm font-medium text-link">{article.topic.title}</p>
          <h2 id={titleId} className="text-h2 font-semibold text-fg">
            {article.title}
          </h2>
          <p className="text-body-sm text-fg-secondary">
            {t('updated', {
              date: lastUpdatedDay(article.publishedAt),
              minutes: article.readMinutes,
            })}
          </p>
        </header>
        <LegalMarkdown source={article.body} />

        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
          <p className="text-body-md font-medium text-fg">{t('helpful')}</p>
          {vote ? (
            <p role="status" className="animate-enter text-body-sm text-fg-secondary">
              {vote === 'yes' ? t('thanks') : t('thanksNo')}
            </p>
          ) : (
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setVote('yes')}>
                {t('yes')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setVote('no')}>
                {t('no')}
              </Button>
            </div>
          )}
        </div>
      </article>

      {article.related.length > 0 ? (
        <section aria-labelledby={`${titleId}-related`} className="flex flex-col gap-2">
          <Overline id={`${titleId}-related`}>{t('related')}</Overline>
          <ul className="flex flex-col rounded-2xl border border-line bg-surface px-4 py-2">
            {article.related.map((related) => (
              <li key={related.slug}>
                <ArticleLink slug={related.slug} title={related.title} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
