'use client';

import { useTranslations } from 'next-intl';

import { isFeedLive } from '../../api';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { syncFeed } from '../../lib/feed-sync';
import type { FeedOverlay } from '../../lib/feed-ui-store';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import type { MenuItem } from '../post/action-menu';
import { openFresh, openOver } from '../post/overlay-return';
import { countShare } from '../post/share-overlay';
import { useSafetyToasts } from './use-safety-toasts';

type Options = {
  /**
   * `feed`: the ⋯ menu on a post (design "Post menu"). `viewer`: the shorter "Post options"
   * list inside the post viewer, Report first.
   */
  variant: 'feed' | 'viewer';
  /** The viewer to come back to after Report or Block popups opened from it. */
  returnTo?: FeedOverlay;
};

/** Turns comments on or off on your post; with the API the server keeps it. */
function setCommentsOff(post: FeedPost, isOff: boolean): void {
  const changed = { ...post, areCommentsOff: isOff || undefined };
  const show = (next: FeedPost) => {
    useFeedStore.getState().updatePost(next);
    if (isFeedLive()) useFeedCache.getState().remember({ posts: [next] });
  };
  show(changed);
  syncFeed(
    (api) => api.updatePost(post.id, { commentsOff: isOff }),
    () => show(post),
  );
}

/**
 * What ⋯ offers on a post. Your post: Edit post, Change who can see it, Turn comments off or
 * on, Copy link, Delete post. Someone else's: Hide, Not interested, Mute, Copy link, their
 * profile, Cancel partner request when you sent one, then Report and Block.
 */
export function usePostMenuItems(
  post: FeedPost | undefined,
  { variant, returnTo }: Options,
): MenuItem[] {
  const t = useTranslations('Feed.Menu');
  const toasts = useSafetyToasts();
  const isMuted = useFeedStore((state) => (post ? !!state.muted[post.authorId] : false));
  const isRequested = useFeedStore((state) => (post ? !!state.requested[post.authorId] : false));
  if (!post) return [];

  const store = useFeedStore.getState;
  const author = feedPerson(post.authorId);
  const target = { type: 'post', id: post.id } as const;
  const openNext = (next: FeedOverlay) => (returnTo ? openOver(next, returnTo) : openFresh(next));
  const copyLink: MenuItem = {
    id: 'copy',
    label: t('copyLink'),
    icon: 'link',
    onSelect: () => {
      void toasts.copyLink(target);
      countShare(target);
    },
  };

  if (post.authorId === ME_ID) {
    const edit = () => openFresh({ kind: 'composer', mode: 'post', editPostId: post.id });
    return [
      { id: 'edit', label: t('edit'), icon: 'pencil', onSelect: edit },
      { id: 'audience', label: t('audience'), icon: 'users', onSelect: edit },
      {
        id: 'comments',
        label: post.areCommentsOff ? t('commentsOn') : t('commentsOff'),
        icon: 'comment',
        onSelect: () => {
          setCommentsOff(post, !post.areCommentsOff);
          toasts.commentsToggled(!post.areCommentsOff);
        },
      },
      copyLink,
      {
        id: 'delete',
        label: t('delete'),
        icon: 'trash',
        isDanger: true,
        hasDivider: true,
        onSelect: () => openNext({ kind: 'deletePost', postId: post.id }),
      },
    ];
  }

  const report: MenuItem = {
    id: 'report',
    label: t('report'),
    icon: 'flag',
    isDanger: true,
    hasDivider: variant === 'feed',
    onSelect: () => openNext({ kind: 'report', target }),
  };
  const notInterested: MenuItem = {
    id: 'not-interested',
    label: t('notInterested'),
    icon: 'x',
    onSelect: () => {
      store().markNotInterested(post.id);
      toasts.notInterested('post');
    },
  };
  if (variant === 'viewer') return [report, notInterested, copyLink];

  return [
    {
      id: 'hide',
      label: t('hide'),
      icon: 'eye-off',
      onSelect: () => {
        store().hidePost(post.id);
        toasts.hidden(post.id);
      },
    },
    ...(author.relationship === 'partner' ? [] : [notInterested]),
    {
      id: 'mute',
      label: isMuted ? t('unmute', { name: author.name }) : t('mute', { name: author.name }),
      icon: isMuted ? 'volume' : 'volume-off',
      onSelect: () => {
        if (isMuted) {
          store().unmute(author.id);
          toasts.unmuted(author);
        } else {
          store().mute(author.id);
          toasts.muted(author);
        }
      },
    },
    copyLink,
    ...(isRequested
      ? [
          {
            id: 'cancel-request',
            label: t('cancelRequest'),
            icon: 'users' as const,
            onSelect: () => {
              store().cancelRequest(author.id);
              toasts.requestCancelled(author);
            },
          },
        ]
      : []),
    report,
    {
      id: 'block',
      label: t('block', { name: author.name }),
      icon: 'ban',
      isDanger: true,
      onSelect: () => openNext({ kind: 'block', personId: author.id }),
    },
  ];
}
