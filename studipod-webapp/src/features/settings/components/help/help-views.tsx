'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import {
  ARTICLE_META,
  articleHref,
  articlesIn,
  HELP_TOPICS,
  searchArticles,
  TOPIC_ICONS,
  topicHref,
  type HelpArticleId,
  type HelpTopic,
} from '../../lib/help-articles';
import { HELP_ROOT } from '../../lib/sections';
import { ListCard, ListRow, Overline, PhoneTitle, useAccountSummary } from '../settings-frame';
import { ArticleLink, HelpSearch, StillStuck, TOUR_HREF, useArticleText } from './help-parts';

/**
 * Help & support (design "Help — help centre"): search, the tour, every topic with its
 * articles, and Contact support. Phones list the topics as rows that open their articles.
 * With `?q=` the topics give way to the search results.
 */
export function HelpHome({ query }: { query: string }) {
  const t = useTranslations('Help');
  const summary = useAccountSummary();
  const textOf = useArticleText();
  const results = query ? searchArticles(query, textOf) : null;

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PhoneTitle title={t('title')} backHref={SHELL_ROUTES.home} hasTabBar />
      <h2 className="text-h3 font-semibold text-fg max-md:sr-only">
        {summary.firstName ? t('greeting', { name: summary.firstName }) : t('greetingNoName')}
      </h2>
      {/* Keyed so going Back to another query shows that query in the field. */}
      <HelpSearch key={query} initialQuery={query} />

      {results ? (
        <SearchResults query={query} results={results} />
      ) : (
        <>
          <TourCard />
          <PhoneTopics />
          <TopicGrid />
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

function PhoneTopics() {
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
        {HELP_TOPICS.map((topic) => (
          <li key={topic} className="border-t border-line">
            <ListRow
              href={topicHref(topic)}
              icon={TOPIC_ICONS[topic]}
              label={t(`topics.${topic}`)}
            />
          </li>
        ))}
      </ListCard>
    </nav>
  );
}

function TopicGrid() {
  const t = useTranslations('Help');
  const textOf = useArticleText();
  return (
    <div className="grid enter-stagger grid-cols-1 gap-4 max-md:hidden @2xl:grid-cols-2">
      {HELP_TOPICS.map((topic) => (
        <section
          key={topic}
          aria-labelledby={`help-topic-${topic}`}
          className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5"
        >
          <h2
            id={`help-topic-${topic}`}
            className="flex items-center gap-2 text-h4 font-semibold text-fg"
          >
            <ShellIcon name={TOPIC_ICONS[topic]} size={18} className="text-icon-strong" />
            {t(`topics.${topic}`)}
          </h2>
          <ul className="flex flex-col">
            {articlesIn(topic).map((id) => (
              <li key={id}>
                <ArticleLink id={id} title={textOf(id).title} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function SearchResults({ query, results }: { query: string; results: readonly HelpArticleId[] }) {
  const t = useTranslations('Help');
  const textOf = useArticleText();
  const titleId = useId();

  if (results.length === 0) {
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
        <Overline id={titleId}>{t('results', { count: results.length })}</Overline>
      </div>
      <ul className="flex enter-stagger flex-col overflow-hidden rounded-2xl border border-line bg-surface">
        {results.map((id) => {
          const text = textOf(id);
          return (
            <li key={id} className="border-line not-first:border-t">
              <Link
                href={articleHref(id)}
                className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-canvas focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.35)] focus-visible:outline-none md:px-5"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body-md font-medium text-fg">{text.title}</span>
                  <span className="truncate text-body-sm text-fg-secondary">
                    {t('resultMeta', {
                      topic: t(`topics.${ARTICLE_META[id].topic}`),
                      summary: text.summary,
                    })}
                  </span>
                </span>
                <ShellIcon name="chev-right" size={18} className="text-icon" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** `/help/topics/<topic>`: a topic's articles (phones reach articles this way). */
export function HelpTopicView({ topic }: { topic: HelpTopic }) {
  const t = useTranslations('Help');
  const textOf = useArticleText();
  const title = t(`topics.${topic}`);
  const titleId = useId();

  return (
    <div className="flex flex-col gap-4">
      <PhoneTitle title={title} backHref={HELP_ROOT} />
      <HelpBreadcrumb current={title} />
      <section aria-labelledby={titleId} className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg max-md:sr-only">
          {title}
        </h2>
        <ul className="flex enter-stagger flex-col overflow-hidden rounded-2xl border border-line bg-surface">
          {articlesIn(topic, { listedOnly: false }).map((id) => {
            const text = textOf(id);
            return (
              <li key={id} className="border-line not-first:border-t">
                <Link
                  href={articleHref(id)}
                  className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-canvas focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.35)] focus-visible:outline-none"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body-md font-medium text-fg">{text.title}</span>
                    <span className="text-body-sm text-fg-secondary">{text.summary}</span>
                  </span>
                  <ShellIcon name="chev-right" size={18} className="text-icon" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function HelpBreadcrumb({ current, topic }: { current: string; topic?: HelpTopic }) {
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
              <Link href={topicHref(topic)} className="hover:text-fg hover:underline">
                {t(`topics.${topic}`)}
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
 * its sections, Was this helpful? and three related articles.
 */
export function HelpArticleView({ article }: { article: HelpArticleId }) {
  const t = useTranslations('Help');
  const ta = useTranslations('Help.articles');
  const textOf = useArticleText();
  const text = textOf(article);
  const { topic, related } = ARTICLE_META[article];
  const [vote, setVote] = useState<'yes' | 'no' | null>(null);
  const titleId = useId();

  return (
    <div className="flex flex-col gap-4">
      <PhoneTitle title={t(`topics.${topic}`)} backHref={topicHref(topic)} />
      <HelpBreadcrumb current={text.title} topic={topic} />
      <article
        aria-labelledby={titleId}
        className="flex animate-enter flex-col gap-5 rounded-2xl border border-line bg-surface p-4 md:p-6"
      >
        <header className="flex flex-col gap-1">
          <p className="text-body-sm font-medium text-link">{t(`topics.${topic}`)}</p>
          <h2 id={titleId} className="text-h2 font-semibold text-fg">
            {text.title}
          </h2>
          <p className="text-body-sm text-fg-secondary">
            {t('updated', {
              date: ta(`${article}.updated`),
              minutes: Number(ta.raw(`${article}.minutes`)),
            })}
          </p>
        </header>
        {text.sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-1.5">
            <h3 className="text-h4 font-semibold text-fg">{section.title}</h3>
            <p className="text-body-md text-fg-secondary">{section.body}</p>
          </section>
        ))}

        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
          <p className="text-body-md font-medium text-fg">{t('helpful')}</p>
          {vote ? (
            <p role="status" className="animate-fade-in text-body-sm text-fg-secondary">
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

      <section aria-labelledby={`${titleId}-related`} className="flex flex-col gap-2">
        <Overline id={`${titleId}-related`}>{t('related')}</Overline>
        <ul className={cn('flex flex-col rounded-2xl border border-line bg-surface px-4 py-2')}>
          {related.map((id) => (
            <li key={id}>
              <ArticleLink id={id} title={textOf(id).title} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
