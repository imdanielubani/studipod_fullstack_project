'use client';

import { useSharePrefetch } from '../../hooks/use-feed-prefetch';
import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { postHref } from '../../lib/feed-routes';
import { likeState, useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import { feedPerson } from '../../lib/sample-feed';
import type { FeedMedia, FeedPerson, FeedPost } from '../../lib/types';
import { ActionButton, LikeButton } from '../post/post-actions';
import { LikedByLine, PostHeader } from '../post/post-card';
import { SuggestionRow } from './follow-button';
import { LivePostResults } from './live-post-results';
import {
  SEARCH_PANEL_ID,
  searchTabId,
  splitMatches,
  suggestTerms,
  type SearchResults,
  type SearchTab,
} from './people-logic';
import type { LivePostSearch } from './use-live-post-search';

/** Top shows a few people and posts; their tabs show everyone and everything. */
const TOP_PEOPLE = 3;
const TOP_POSTS = 6;

type SearchResultsPanelProps = {
  tab: SearchTab;
  query: string;
  results: SearchResults;
  onSeeAllPeople: () => void;
  /** Opening a result keeps the search among your recent searches. */
  onOpenResult: () => void;
  /** With the API: posts from the server's search, in place of `results.posts`. */
  livePosts?: LivePostSearch;
};

/** The selected tab's results (design "Search results (Top)"). */
export function SearchResultsPanel({
  tab,
  query,
  results,
  onSeeAllPeople,
  onOpenResult,
  livePosts,
}: SearchResultsPanelProps) {
  const t = useTranslations('Feed.Search');
  const showPeople = tab !== 'posts';
  const showPosts = tab !== 'people';
  const people = tab === 'top' ? results.people.slice(0, TOP_PEOPLE) : results.people;
  const posts = tab === 'top' ? results.posts.slice(0, TOP_POSTS) : results.posts;
  return (
    <div
      id={SEARCH_PANEL_ID}
      role="tabpanel"
      aria-labelledby={searchTabId(tab)}
      className="flex animate-fade-in flex-col gap-4"
    >
      {showPeople ? (
        <PeopleResults
          query={query}
          people={people}
          postAuthorIds={results.postAuthorIds}
          canSeeAll={tab === 'top' && results.people.length > TOP_PEOPLE}
          onSeeAll={onSeeAllPeople}
          onOpen={onOpenResult}
        />
      ) : null}
      {showPosts && livePosts ? (
        <LivePostsArea tab={tab} query={query} search={livePosts} onOpen={onOpenResult} />
      ) : showPosts ? (
        posts.length > 0 ? (
          <PostResults query={query} posts={posts} onOpen={onOpenResult} />
        ) : tab === 'posts' ? (
          <p className="py-6 text-center text-body-md text-fg-secondary">
            {t('noPosts', { query: query.trim() })}
          </p>
        ) : null
      ) : null}
    </div>
  );
}

/** The server's posts, or on the Posts tab why there are none yet. */
function LivePostsArea({
  tab,
  query,
  search,
  onOpen,
}: {
  tab: SearchTab;
  query: string;
  search: LivePostSearch;
  onOpen: () => void;
}) {
  const t = useTranslations('Feed.Search');
  if (search.posts.length > 0) {
    return (
      <LivePostResults
        query={query}
        search={search}
        limit={tab === 'top' ? TOP_POSTS : undefined}
        onOpen={onOpen}
      />
    );
  }
  // Top: people may be all there is, so only a failure is worth a word.
  if (tab !== 'posts' && !search.isError) return null;
  if (search.isLoading) {
    return (
      <p role="status" className="py-6 text-center text-body-md text-fg-secondary">
        {t('searching')}
      </p>
    );
  }
  if (search.isError) {
    return (
      <div role="alert" className="flex animate-enter flex-col items-center gap-2 py-6">
        <p className="text-body-md text-fg-secondary">{t('postsError')}</p>
        <button
          type="button"
          onClick={search.retry}
          className="h-9 cursor-pointer rounded-lg border border-line bg-surface px-4 text-body-md font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] motion-reduce:transition-none"
        >
          {t('tryAgain')}
        </button>
      </div>
    );
  }
  return (
    <p className="py-6 text-center text-body-md text-fg-secondary">
      {t('noPosts', { query: query.trim() })}
    </p>
  );
}

type DetailCopy = { yourPartner: string; you: string; postsAbout: string };

/**
 * Who they are, then why they matched: posts about the search, a bio that mentions it, or
 * their exam (design "Search results (Top)").
 */
function personDetail(
  person: FeedPerson,
  query: string,
  isPostMatch: boolean,
  copy: DetailCopy,
): string {
  const needle = query.trim().toLowerCase();
  const who =
    person.relationship === 'you'
      ? copy.you
      : person.relationship === 'partner'
        ? copy.yourPartner
        : person.profession;
  if (isPostMatch) return `${who} · ${copy.postsAbout}`;
  const isBioMatch =
    person.bio.toLowerCase().includes(needle) &&
    !person.exam.toLowerCase().includes(needle) &&
    !person.name.toLowerCase().includes(needle);
  const why = isBioMatch ? person.bio.replace(/\.$/, '') : person.exam;
  return `${who} · ${why}`;
}

type PeopleResultsProps = {
  query: string;
  people: readonly FeedPerson[];
  postAuthorIds: ReadonlySet<string>;
  canSeeAll: boolean;
  onSeeAll: () => void;
  onOpen: () => void;
};

function PeopleResults({
  query,
  people,
  postAuthorIds,
  canSeeAll,
  onSeeAll,
  onOpen,
}: PeopleResultsProps) {
  const t = useTranslations('Feed.Search');
  const titleId = useId();
  if (people.length === 0) {
    return (
      <p className="py-6 text-center text-body-md text-fg-secondary">
        {t('noPeople', { query: query.trim() })}
      </p>
    );
  }
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3.5 border-b border-line pb-5 md:rounded-2xl md:border md:bg-surface md:px-5 md:py-[21px]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-h4 font-semibold text-fg">
          {t('people')}
        </h2>
        {canSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            aria-label={t('seeAllPeople')}
            className="cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('seeAll')}
          </button>
        ) : null}
      </div>
      {/* A click on a name or avatar opens the profile; keep the search among recent ones. */}
      <ul className="flex enter-stagger flex-col gap-3.5" onClickCapture={onOpen}>
        {people.map((person) => (
          <li key={person.id}>
            <SuggestionRow
              person={person}
              isDetailOneLine
              detail={personDetail(person, query, postAuthorIds.has(person.id), {
                yourPartner: t('yourPartner'),
                you: t('you'),
                postsAbout: t('postsAbout', { query: query.trim() }),
              })}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

type PostResultsProps = { query: string; posts: readonly FeedPost[]; onOpen: () => void };

/** Posts: cards with the match highlighted (tablet and desktop), a photo grid on phones. */
function PostResults({ query, posts, onOpen }: PostResultsProps) {
  const t = useTranslations('Feed.Search');
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3.5 md:gap-4">
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {t('posts')}
      </h2>
      <ul className="hidden enter-stagger flex-col gap-4 md:flex">
        {posts.map((post) => (
          <li key={post.id}>
            <SearchPostCard post={post} query={query} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      <ul className="grid enter-stagger grid-cols-3 gap-[3px] md:hidden">
        {posts.map((post) => (
          <li key={post.id}>
            <PostTile post={post} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {splitMatches(text, query).map((part, index) =>
        part.isMatch ? (
          <mark key={index} className="bg-transparent font-semibold text-link">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

/** A post in the results: who posted it, the caption (opening the post), Like, Comment, Share. */
function SearchPostCard({
  post,
  query,
  onOpen,
}: {
  post: FeedPost;
  query: string;
  onOpen: () => void;
}) {
  const t = useTranslations('Feed.PostCard');
  const ts = useTranslations('Feed.Search');
  const open = useFeedUi((state) => state.open);
  const shareIntent = useSharePrefetch();
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const { isLiked, count } = likeState(likes, post.id, post.likeCount, post.isLikedByYou);
  const author = feedPerson(post.authorId);
  return (
    <article
      aria-label={ts('openPost', { name: author.name })}
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-shadow duration-200 ease-out hover:shadow-elevation-sm"
    >
      <PostHeader post={post} />
      <PrefetchLink
        href={postHref(post.id)}
        onClick={onOpen}
        className="mx-4 mb-2 rounded-sm text-body-md whitespace-pre-line text-fg focus-visible:shadow-focus focus-visible:outline-none"
      >
        <Highlighted text={post.caption} query={query} />
      </PrefetchLink>
      <div className="flex items-center gap-1 px-2 pb-1">
        <LikeButton isLiked={isLiked} count={count} onToggle={() => toggleLike(post.id, isLiked)} />
        <ActionButton
          icon="comment"
          count={post.commentCount}
          label={`${t('comment')}, ${t('commentCount', { count: post.commentCount })}`}
          onClick={() => open({ kind: 'viewer', postId: post.id, showComments: true })}
        />
        <ActionButton
          icon="send"
          count={post.shareCount}
          label={`${t('share')}, ${t('shareCount', { count: post.shareCount })}`}
          onClick={() => open({ kind: 'share', target: { type: 'post', id: post.id } })}
          intent={shareIntent}
        />
      </div>
      <LikedByLine post={post} isLiked={isLiked} count={count} />
    </article>
  );
}

const coverOf = (media: FeedMedia) => (media.kind === 'photo' ? media.src : media.poster);

/** A square photo tile that opens the post (phones). */
function PostTile({ post, onOpen }: { post: FeedPost; onOpen: () => void }) {
  const t = useTranslations('Feed.Search');
  const first = post.media[0];
  const author = feedPerson(post.authorId);
  return (
    <PrefetchLink
      href={postHref(post.id)}
      onClick={onOpen}
      aria-label={t('openPost', { name: author.name })}
      className="group relative block aspect-square overflow-hidden bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
    >
      {first ? (
        <Image
          src={coverOf(first)}
          alt={first.alt}
          fill
          sizes="33vw"
          className="object-cover transition-transform duration-300 ease-out group-active:scale-[0.98]"
        />
      ) : (
        <span className="absolute inset-0 overflow-hidden bg-brand-soft p-2 text-caption font-medium text-fg">
          <span className="line-clamp-4 break-words whitespace-pre-line">{post.caption}</span>
        </span>
      )}
      {post.media.length > 1 || first?.kind === 'video' ? (
        <ShellIcon
          name={first?.kind === 'video' ? 'video' : 'layers'}
          size={16}
          className="absolute top-1.5 right-1.5 text-white drop-shadow"
        />
      ) : null}
    </PrefetchLink>
  );
}

/** Nothing matched (design "Search, no results"): check the spelling, or try these. */
export function NoResults({
  query,
  onSearch,
}: {
  query: string;
  onSearch: (term: string) => void;
}) {
  const t = useTranslations('Feed.Search');
  // The suggested words come from the sample; with the API there are none to offer.
  const terms = isFeedLive() ? [] : suggestTerms(query);
  return (
    <div
      role="status"
      className={cn(
        // Phones: lower down the screen, as in the design (about a third of the way).
        'flex animate-enter flex-col items-center gap-2 px-4 pt-[min(263px,30vh)] pb-12 text-center md:py-20',
      )}
    >
      <span
        aria-hidden
        className="mb-2 grid size-16 place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="search" size={24} />
      </span>
      <h2 className="text-h4 font-semibold text-fg md:text-h3">
        {t('noResultsTitle', { query: query.trim() })}
      </h2>
      <p className="text-body-sm text-fg-secondary md:text-body-md">{t('noResultsBody')}</p>
      {terms.length > 0 ? (
        <ul
          aria-label={t('tryInstead')}
          className="mt-2 flex enter-stagger flex-wrap justify-center gap-2"
        >
          {terms.map((term) => (
            <li key={term}>
              <button
                type="button"
                onClick={() => onSearch(term)}
                className="h-8 cursor-pointer rounded-full bg-brand-soft px-3 text-body-sm font-medium text-link transition-[background-color,transform] duration-150 ease-out hover:bg-[#dbeafe] focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97]"
              >
                {term}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
