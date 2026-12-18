'use client';

import {
  useCommentsPrefetch,
  useLikersPrefetch,
  useSharePrefetch,
} from '../../hooks/use-feed-prefetch';
import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState, type FormEvent } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import type { Audience, FeedComment, FeedPerson, FeedPost } from '../../lib/types';
import { ExpandableCaption } from '../expandable-caption';
import { FeedAvatar } from '../feed-avatar';
import { reelForPost } from '../reels/reel-data';
import { ActionButton, LikeButton } from './post-actions';
import { isFeedLive } from '../../api';
import { sendComment, useLivePendingCount } from './live-comments';
import { targetPath } from './post-lookup';
import { PostMedia } from './post-media';
import { isTextPost } from './text-post';

const AUDIENCE_ICON = {
  exam: 'audience-exam',
  partners: 'users',
  everyone: 'audience-everyone',
} as const satisfies Record<Audience, string>;

/** "Exam candidates" with its icon, at the end of a post's meta line. */
export function AudienceLabel({ audience, className }: { audience: Audience; className?: string }) {
  const t = useTranslations('Feed.audience');
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <ShellIcon name={AUDIENCE_ICON[audience]} size={14} />
      {t(audience)}
    </span>
  );
}

type FollowLinkProps = { person: FeedPerson; className?: string };

/**
 * "Follow" beside a name (design "Feed/Follow link") for people who are not your partners.
 * Following sends a partner request, so it turns into a grey "Requested".
 */
export function FollowLink({ person, className }: FollowLinkProps) {
  const t = useTranslations('Feed.PostCard');
  const isRequested = useFeedStore((state) => !!state.requested[person.id]);
  const requestPartner = useFeedStore((state) => state.requestPartner);
  const cancelRequest = useFeedStore((state) => state.cancelRequest);
  if (person.relationship !== 'none') return null;
  return (
    <button
      type="button"
      aria-pressed={isRequested}
      aria-label={isRequested ? t('requested') : t('followName', { name: person.name })}
      onClick={() => (isRequested ? cancelRequest(person.id) : requestPartner(person.id))}
      className={cn(
        'cursor-pointer rounded-sm text-[13px] leading-[18px] font-medium transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
        isRequested ? 'text-fg-tertiary' : 'text-link hover:underline',
        className,
      )}
    >
      <span key={String(isRequested)} className="inline-block animate-fade-in">
        {isRequested ? t('requested') : t('follow')}
      </span>
    </button>
  );
}

type PostHeaderProps = {
  post: FeedPost;
  /** Light text over a dark viewer. */
  isOnDark?: boolean;
  /** The ⋯ button; the viewer passes its own. */
  hasMenu?: boolean;
};

/** Avatar, name (with Follow), "Medical doctor · Final FRCA · 2 hours ago · Exam candidates" and ⋯. */
export function PostHeader({ post, isOnDark, hasMenu = true }: PostHeaderProps) {
  const t = useTranslations('Feed.PostCard');
  const open = useFeedUi((state) => state.open);
  const author = feedPerson(post.authorId);
  const href = profileHref(author.id);

  return (
    <div className="flex items-center gap-3 pt-4 pr-2 pb-3 pl-4">
      <PrefetchLink
        href={href}
        aria-label={t('openProfile', { name: author.name })}
        className="shrink-0 rounded-full transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-95"
      >
        <FeedAvatar person={author} size={40} />
      </PrefetchLink>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <PrefetchLink
            href={href}
            className={cn(
              'truncate rounded-sm text-body-md font-medium hover:underline focus-visible:shadow-focus focus-visible:outline-none',
              isOnDark ? 'text-white' : 'text-fg',
            )}
          >
            {author.name}
          </PrefetchLink>
          <FollowLink person={author} />
        </div>
        <p
          className={cn(
            'flex flex-wrap items-center gap-x-1 gap-y-0.5 text-caption',
            isOnDark ? 'text-white/75' : 'text-fg-secondary',
          )}
        >
          <span>
            {/* Phones leave the exam out: "Medical doctor · 2 hours ago". */}
            <span className="md:hidden">
              {t('metaShort', { profession: author.profession, ago: post.ago })}
            </span>
            <span className="max-md:hidden">
              {t('meta', { profession: author.profession, exam: author.exam, ago: post.ago })}
            </span>
          </span>
          {post.status === 'inReview' ? (
            <span className="inline-flex items-center gap-1">
              <ShellIcon name="eye-off" size={14} />
              {t('onlyYou')}
            </span>
          ) : (
            <AudienceLabel audience={post.audience} />
          )}
          {post.isEdited ? <span>· {t('edited')}</span> : null}
        </p>
      </div>
      {hasMenu ? (
        <button
          type="button"
          aria-label={t('more', { name: author.name })}
          aria-haspopup="menu"
          // The post menu drops down from this button on tablet and desktop.
          data-post-menu-trigger={post.id}
          onClick={() => open({ kind: 'postMenu', postId: post.id })}
          className={cn(
            'grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
            isOnDark
              ? 'text-white hover:bg-white/10'
              : 'text-icon-strong hover:bg-subtle active:bg-subtle',
          )}
        >
          <ShellIcon name="more" size={20} />
        </button>
      ) : null}
    </div>
  );
}

/** "Liked by you, Chidi Okafor and 11 others" as a button that opens who liked it. */
export function LikedByLine({
  post,
  isLiked,
  count,
}: {
  post: FeedPost;
  isLiked: boolean;
  count: number;
}) {
  const t = useTranslations('Feed.PostCard');
  const open = useFeedUi((state) => state.open);
  const likersIntent = useLikersPrefetch(post.id);
  if (count === 0) return null;
  const name = post.likedById ? feedPerson(post.likedById).name : null;
  const others = count - (isLiked ? 1 : 0) - (name ? 1 : 0);
  let text: string;
  if (isLiked && name) text = t('likedByYouAndName', { name, count: others });
  else if (isLiked) text = t('likedByYou');
  else if (name && others > 0) text = t('likedByName', { name, count: others });
  else if (name) text = t('likedByOnly', { name });
  // Nobody named to show: just the number.
  else text = t('likeCount', { count });

  return (
    <div className="px-4 pb-2">
      <button
        {...likersIntent}
        type="button"
        aria-haspopup="dialog"
        onClick={() => open({ kind: 'likedBy', postId: post.id })}
        className="cursor-pointer rounded-sm text-left text-[13px] leading-[18px] font-medium text-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {text}
      </button>
    </div>
  );
}

/** One comment in a post's preview: the name in medium, then the text. */
function CommentLine({ comment }: { comment: FeedComment }) {
  const author = feedPerson(comment.authorId);
  return (
    <p className="text-[13px] leading-[18px] text-fg">
      <PrefetchLink
        href={profileHref(author.id)}
        className="mr-1.5 rounded-sm font-medium hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {author.name}
      </PrefetchLink>
      {comment.text}
    </p>
  );
}

/** The comments a post has, including any you added in this visit, minus any you deleted. */
export function useVisibleComments(targetId: string, comments: readonly FeedComment[]) {
  const added = useFeedStore((state) => state.addedComments[targetId]);
  const deleted = useFeedStore((state) => state.deletedComments);
  const known = new Set(comments.map((entry) => entry.id));
  return [...comments, ...(added ?? []).filter((entry) => !known.has(entry.id))].filter(
    (entry) => !deleted[entry.id],
  );
}

/** "Add a comment … Post": a real field, Post turns blue once there is something to send. */
export function CommentBox({ targetId, className }: { targetId: string; className?: string }) {
  const t = useTranslations('Feed.PostCard');
  const id = useId();
  const [text, setText] = useState('');
  const addComment = useFeedStore((state) => state.addComment);
  const me = feedPerson(ME_ID);
  const canPost = text.trim().length > 0;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canPost) return;
    const pending: FeedComment = {
      id: `${targetId}-mine-${Date.now()}`,
      authorId: ME_ID,
      text: text.trim(),
      ago: 'now',
      likeCount: 0,
    };
    addComment(targetId, pending);
    sendComment(targetId, targetId, pending, null);
    setText('');
  };

  return (
    <form
      onSubmit={onSubmit}
      className={cn('flex items-center gap-2.5 border-t border-line px-4 py-3', className)}
    >
      <FeedAvatar person={me} size={28} />
      <label htmlFor={id} className="sr-only">
        {t('addComment')}
      </label>
      <input
        id={id}
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
        placeholder={t('addComment')}
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent text-[13px] leading-[18px] text-fg placeholder:text-fg-tertiary focus:outline-none"
      />
      <button
        type="submit"
        disabled={!canPost}
        className={cn(
          'rounded-sm text-body-md font-medium transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
          canPost ? 'cursor-pointer text-link hover:underline' : 'text-[#93c5fd]',
        )}
      >
        {t('post')}
      </button>
    </form>
  );
}

type PostCardProps = {
  post: FeedPost;
  /** The first post loads its photo straight away. */
  isPriority?: boolean;
  /**
   * The posts listed with this one, in order (the Feed). Opened, the viewer swipes or
   * scrolls through them.
   */
  sequence?: readonly string[];
  className?: string;
};

/**
 * Post card (design "Feed/Post card"): header, caption, photos or video, Like, Comment and
 * Share, who liked it, two comments with "View all", and a comment box. Phones: edge to
 * edge with no rounded corners; tablet and desktop: a 16px-radius card with a border. A long
 * caption shows three lines with "See more"; a text post shows its words larger, up to six
 * lines. Tapping a reel opens it on the Reels page;
 * tapping a photo or video opens the viewer, which then moves through the listed posts.
 * Comment and "View all comments" open the comments over the Feed.
 */
export function PostCard({ post, isPriority, sequence, className }: PostCardProps) {
  const t = useTranslations('Feed.PostCard');
  const router = useRouter();
  const openOverlay = useFeedUi((state) => state.open);
  const reel = useMemo(() => reelForPost(post), [post]);
  const openViewer = () => openOverlay({ kind: 'viewer', postId: post.id, sequence });
  // Comments open over the Feed itself; only the photo or reel opens the post.
  const openComments = () => openOverlay({ kind: 'comments', postId: post.id });
  const commentsIntent = useCommentsPrefetch(post.id);
  const shareIntent = useSharePrefetch();
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const isSaved = useFeedStore((state) => !!state.saved[post.id]);
  const toggleSave = useFeedStore((state) => state.toggleSave);
  const { isLiked, count } = likeState(likes, post.id, post.likeCount, post.isLikedByYou);
  const comments = useVisibleComments(post.id, post.comments);
  const addedCount = comments.length - post.comments.length;
  const livePending = useLivePendingCount(post.id);
  // With the API the post's count is kept up to date; only comments on their way add to it.
  const commentCount = isFeedLive()
    ? post.commentCount + livePending
    : post.commentCount + Math.max(0, addedCount);
  // The first two comments, then any you added during this visit so you can see them.
  const firstTwo = comments.slice(0, 2);
  const sampleIds = new Set(post.comments.map((entry) => entry.id));
  const yours = comments.filter((entry) => !sampleIds.has(entry.id) && !firstTwo.includes(entry));
  const preview = [...firstTwo, ...yours];

  return (
    <article
      aria-labelledby={`post-${post.id}-author`}
      className={cn(
        'flex flex-col overflow-hidden border-y border-line bg-surface md:rounded-2xl md:border',
        className,
      )}
    >
      <span id={`post-${post.id}-author`} className="sr-only">
        {feedPerson(post.authorId).name}
      </span>
      <PostHeader post={post} />
      {post.caption ? (
        isTextPost(post) ? (
          // Words only: the text is the post, so it reads larger and runs longer.
          <ExpandableCaption
            text={post.caption}
            lines={6}
            maxChars={320}
            className="px-4 pb-2 text-body-lg text-fg"
          />
        ) : (
          <ExpandableCaption text={post.caption} className="px-4 pb-3 text-body-md text-fg" />
        )
      ) : null}
      <PostMedia
        media={post.media}
        aspect={post.aspect}
        isPriority={isPriority}
        onOpen={() =>
          reel ? router.push(targetPath({ type: 'reel', id: reel.id })) : openViewer()
        }
      />
      <div className="flex items-center gap-1 px-2 pt-2 pb-1">
        <LikeButton isLiked={isLiked} count={count} onToggle={() => toggleLike(post.id, isLiked)} />
        <ActionButton
          icon="comment"
          count={commentCount}
          label={`${t('comment')}, ${t('commentCount', { count: commentCount })}`}
          onClick={openComments}
          intent={commentsIntent}
        />
        <ActionButton
          icon="send"
          count={post.shareCount}
          label={`${t('share')}, ${t('shareCount', { count: post.shareCount })}`}
          onClick={() => openOverlay({ kind: 'share', target: { type: 'post', id: post.id } })}
          intent={shareIntent}
        />
        <ActionButton
          icon={isSaved ? 'bookmark-filled' : 'bookmark'}
          label={isSaved ? t('unsave') : t('save')}
          isPressed={isSaved}
          onClick={() => toggleSave(post.id)}
          className="ml-auto min-w-10"
        />
      </div>
      <LikedByLine post={post} isLiked={isLiked} count={count} />
      {post.areCommentsOff ? (
        <p className="px-4 pb-3 text-[13px] leading-[18px] text-fg-secondary">{t('commentsOff')}</p>
      ) : (
        <>
          {preview.length > 0 ? (
            <div className="flex flex-col gap-1.5 px-4 pb-3">
              {preview.map((entry) => (
                <CommentLine key={entry.id} comment={entry} />
              ))}
              {commentCount > preview.length ? (
                <button
                  type="button"
                  onClick={openComments}
                  className="w-fit cursor-pointer rounded-sm text-left text-[13px] leading-[18px] text-fg-secondary hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                >
                  {t('viewAll', { count: commentCount })}
                </button>
              ) : null}
            </div>
          ) : null}
          <CommentBox targetId={post.id} />
        </>
      )}
    </article>
  );
}
