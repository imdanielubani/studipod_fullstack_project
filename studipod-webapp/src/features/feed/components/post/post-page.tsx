'use client';

import { useSharePrefetch } from '../../hooks/use-feed-prefetch';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { FEED_ROUTES } from '../../lib/feed-routes';
import type { FeedPost } from '../../lib/types';
import { ExpandableCaption } from '../expandable-caption';
import { CommentsPanel, useCommentCount } from './comments-panel';
import { openFresh } from './overlay-return';
import { LikedByLine, PostHeader } from './post-card';
import { ActionButton, LikeButton } from './post-actions';
import { useFeedPost, useFeedPostState } from './post-lookup';
import { FeedSpinner } from '../home/feed-end';
import { PostMedia } from './post-media';
import { PostUnavailable } from './post-unavailable';
import { isTextPost, TextPostSurface } from './text-post';

function PostActionsRow({ post, onComment }: { post: FeedPost; onComment: () => void }) {
  const t = useTranslations('Feed.PostCard');
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const isSaved = useFeedStore((state) => !!state.saved[post.id]);
  const toggleSave = useFeedStore((state) => state.toggleSave);
  const commentCount = useCommentCount(post);
  const { isLiked, count } = likeState(likes, post.id, post.likeCount, post.isLikedByYou);
  const shareIntent = useSharePrefetch();
  return (
    <>
      <div className="flex items-center gap-1 px-2 pt-2 pb-1">
        <LikeButton isLiked={isLiked} count={count} onToggle={() => toggleLike(post.id, isLiked)} />
        <ActionButton
          icon="comment"
          count={commentCount}
          label={`${t('comment')}, ${t('commentCount', { count: commentCount })}`}
          onClick={onComment}
        />
        <ActionButton
          icon="send"
          count={post.shareCount}
          label={`${t('share')}, ${t('shareCount', { count: post.shareCount })}`}
          onClick={() => openFresh({ kind: 'share', target: { type: 'post', id: post.id } })}
          intent={shareIntent}
        />
        <ActionButton
          icon="bookmark"
          label={isSaved ? t('unsave') : t('save')}
          isPressed={isSaved}
          onClick={() => toggleSave(post.id)}
          className="ml-auto min-w-10"
        />
      </div>
      <LikedByLine post={post} isLiked={isLiked} count={count} />
    </>
  );
}

function PostDetail({ post, focusCommentId }: { post: FeedPost; focusCommentId?: string }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const focusComment = () => panelRef.current?.querySelector<HTMLInputElement>('input')?.focus();

  return (
    <article className="mx-auto flex w-full max-w-[640px] animate-enter flex-col overflow-hidden border-y border-line bg-surface md:rounded-2xl md:border lg:grid lg:h-[min(820px,calc(100dvh-160px))] lg:max-w-[1080px] lg:grid-cols-[minmax(0,1fr)_400px]">
      {isTextPost(post) ? (
        // Words only: on desktop they fill the left side; narrower, they show under the name.
        <div className="hidden lg:flex lg:min-h-0">
          <TextPostSurface text={post.caption} />
        </div>
      ) : (
        <div className="flex items-center bg-[#050a17] lg:min-h-0">
          <PostMedia
            media={post.media}
            aspect={post.aspect}
            sizes="(min-width: 1024px) 680px, 640px"
            isPriority
          />
        </div>
      )}
      <div className="flex min-h-0 flex-col lg:border-l lg:border-line">
        <PostHeader post={post} />
        {post.caption ? (
          <ExpandableCaption
            text={post.caption}
            className={cn(
              'px-4 pb-3 text-body-md text-fg',
              isTextPost(post) && 'text-body-lg lg:hidden',
            )}
          />
        ) : null}
        <div className="order-last lg:order-none">
          <PostActionsRow post={post} onComment={focusComment} />
        </div>
        <div
          ref={panelRef}
          className="flex min-h-[320px] flex-1 flex-col border-t border-line lg:min-h-0"
        >
          <CommentsPanel
            post={post}
            hasHeader={false}
            focusCommentId={focusCommentId}
            onReport={(comment) =>
              openFresh({
                kind: 'report',
                target: { type: 'comment', id: comment.id, parentId: post.id },
              })
            }
            className="flex-1"
          />
        </div>
      </div>
    </article>
  );
}

/**
 * A post on its own page (/feed/posts/<id>, where copied links lead): the same post as the
 * viewer, inside the app. Desktop: photo on the left, the post and its comments on the
 * right. Tablet and phone: one column. Unknown, deleted or blocked posts show "This post
 * isn’t available". From a notification about a comment (`?comment=`), that comment is
 * scrolled to and highlighted (its thread opened for a reply); a deleted one is just absent.
 */
export function PostPage({ postId, focusCommentId }: { postId: string; focusCommentId?: string }) {
  const t = useTranslations('Feed.Viewer');
  const post = useFeedPost(postId);
  const loadState = useFeedPostState(postId);
  const isBlocked = useFeedStore((state) => (post ? !!state.blocked[post.authorId] : false));
  usePhonePageHeader({ title: t('pageTitle'), backHref: FEED_ROUTES.feed, hasTabBar: false });

  return (
    <div className="flex w-full flex-1 flex-col pb-6 md:px-6 md:py-6 lg:px-8">
      {loadState === 'loading' ? (
        <div className="grid flex-1 place-items-center px-4 py-10">
          <FeedSpinner label={t('loading')} />
        </div>
      ) : post && !isBlocked ? (
        <PostDetail post={post} focusCommentId={focusCommentId} />
      ) : (
        <div className="grid flex-1 place-items-center px-4 py-10">
          <PostUnavailable />
        </div>
      )}
    </div>
  );
}
