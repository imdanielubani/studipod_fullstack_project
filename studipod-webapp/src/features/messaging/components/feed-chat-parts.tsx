'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Avatar } from '@/features/app-shell/components/avatar';
import { toneFor } from '@/features/feed/api/adapt';
import { FeedAvatar } from '@/features/feed/components/feed-avatar';
import { postHref, profileHref } from '@/features/feed/lib/feed-routes';
import {
  targetPath,
  useFeedPost,
  useFeedPostState,
} from '@/features/feed/components/post/post-lookup';
import { isRemoteMedia } from '@/features/feed/components/post/post-media';
import { PlayGlyph } from '@/features/feed/components/reels/reel-controls';
import { findFeedPerson, ME_ID } from '@/features/feed/lib/sample-feed';
import type { FeedMedia } from '@/features/feed/lib/types';
import { cn } from '@/lib/utilities/cn';

import type { SharedPostView, SharedProfileView, StoryReplyView } from '../api/contract';
import { personOf, type PersonId, type SharedPostRef } from '../lib/sample-messages';
import { BigEmoji, isEmojiOnly, StoryReplyPreview } from './story-reply-preview';

const coverOf = (media: FeedMedia) => (media.kind === 'photo' ? media.src : media.poster);

/**
 * A Feed post shared in a message (design 20B · Feed, "Shared post in Messages"): who
 * posted it, its first photo, the start of the caption and View post, which opens it.
 */
export function SharedPostCard({ postId }: { postId: string }) {
  const t = useTranslations('Messages.sharedPost');
  // From the Feed's cache, or loaded from the server when this chat is the first place it shows.
  const post = useFeedPost(postId);
  const state = useFeedPostState(postId);
  const author = post ? findFeedPerson(post.authorId) : undefined;
  if (state === 'loading') {
    return (
      <div
        role="status"
        aria-label={t('loading')}
        className="h-[236px] w-[320px] max-w-full animate-pulse rounded-2xl border border-line bg-subtle motion-reduce:animate-none"
      />
    );
  }
  if (!post || !author) return <UnavailablePost />;
  const cover = post.media[0];
  const coverSrc = cover ? coverOf(cover) : '';
  return (
    <article
      aria-label={t('label', { name: author.name })}
      className="flex w-[320px] max-w-full animate-enter flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left"
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <FeedAvatar person={author} size={28} />
        <p className="min-w-0 truncate text-body-md font-medium text-fg">{author.name}</p>
      </div>
      {coverSrc ? (
        <PrefetchLink
          href={postHref(post.id)}
          tabIndex={-1}
          aria-hidden
          className="relative block aspect-[16/9] bg-subtle"
        >
          <Image
            src={coverSrc}
            alt=""
            fill
            sizes="320px"
            unoptimized={isRemoteMedia(coverSrc)}
            className="object-cover"
          />
        </PrefetchLink>
      ) : null}
      <div className="flex flex-col gap-1 px-3 py-2.5">
        <p className="line-clamp-3 text-body-md text-fg">{post.caption}</p>
        <PrefetchLink
          href={postHref(post.id)}
          aria-label={t('viewPostLabel', { name: author.name })}
          className="w-fit rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('viewPost')}
        </PrefetchLink>
      </div>
    </article>
  );
}

function UnavailablePost() {
  const t = useTranslations('Messages.sharedPost');
  return (
    <p className="w-[320px] max-w-full rounded-2xl border border-dashed border-line bg-subtle px-4 py-3 text-body-sm text-fg-tertiary italic">
      {t('unavailable')}
    </p>
  );
}

/**
 * A post or reel sent to a live chat, drawn from what the server says this reader may see:
 * deleted, removed or not shared with them shows that it isn't available.
 */
export function LiveSharedPostCard({ card }: { card: SharedPostView }) {
  const t = useTranslations('Messages.sharedPost');
  if (!card.isAvailable || !card.author || !card.kind) return <UnavailablePost />;
  const isReel = card.kind === 'reel';
  const href = targetPath({ type: isReel ? 'reel' : 'post', id: card.id });
  const name = card.author.fullName;
  return (
    <article
      aria-label={isReel ? t('reelLabel', { name }) : t('label', { name })}
      className="flex w-[320px] max-w-full animate-enter flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left"
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <FeedAvatar
          person={{
            initials: card.author.initials,
            tone: toneFor(card.author.id),
            photoUrl: card.author.avatarUrl,
          }}
          size={28}
        />
        <p className="min-w-0 truncate text-body-md font-medium text-fg">{name}</p>
      </div>
      {card.imageUrl ? (
        <PrefetchLink
          href={href}
          tabIndex={-1}
          aria-hidden
          className={cn('relative block bg-subtle', isReel ? 'aspect-[4/5]' : 'aspect-[16/9]')}
        >
          <Image
            src={card.imageUrl}
            alt=""
            fill
            sizes="320px"
            // Signed, short-lived links from private storage: the optimiser can't fetch them.
            unoptimized
            className="object-cover"
          />
          {card.isVideo ? (
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-11 place-items-center rounded-full bg-black/55 text-white">
                <PlayGlyph size="md" />
              </span>
            </span>
          ) : null}
        </PrefetchLink>
      ) : null}
      <div className="flex flex-col gap-1 px-3 py-2.5">
        {card.text ? <p className="line-clamp-3 text-body-md text-fg">{card.text}</p> : null}
        <PrefetchLink
          href={href}
          aria-label={isReel ? t('viewReelLabel', { name }) : t('viewPostLabel', { name })}
          className="w-fit rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {isReel ? t('viewReel') : t('viewPost')}
        </PrefetchLink>
      </div>
    </article>
  );
}

function UnavailableProfile() {
  const t = useTranslations('Messages.sharedProfile');
  return (
    <p className="w-[320px] max-w-full rounded-2xl border border-dashed border-line bg-subtle px-4 py-3 text-body-sm text-fg-tertiary italic">
      {t('unavailable')}
    </p>
  );
}

/**
 * Someone's profile sent to a live chat, drawn from what the server says this reader may see:
 * their photo, full name, exam and View profile. A closed account, or a block either way,
 * shows that it isn't available.
 */
export function LiveSharedProfileCard({ card }: { card: SharedProfileView }) {
  const t = useTranslations('Messages.sharedProfile');
  if (!card.isAvailable || !card.fullName) return <UnavailableProfile />;
  const name = card.fullName;
  const initials = card.initials ?? '';
  const details = [card.isPartner ? t('partner') : '', card.exam].filter(Boolean).join(' · ');
  return (
    <article
      aria-label={card.isMe ? t('ownLabel') : t('label', { name })}
      className="flex w-[320px] max-w-full animate-enter items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left"
    >
      {card.avatarUrl ? (
        <Avatar initials={initials} photoUrl={card.avatarUrl} size={44} />
      ) : (
        <FeedAvatar person={{ initials, tone: toneFor(card.id) }} size={44} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate text-body-md font-medium text-fg">{name}</p>
        {details ? <p className="truncate text-body-sm text-fg-secondary">{details}</p> : null}
        <PrefetchLink
          href={profileHref(card.isMe ? ME_ID : card.id)}
          aria-label={card.isMe ? t('viewOwnProfileLabel') : t('viewProfileLabel', { name })}
          className="w-fit rounded-sm text-body-sm font-medium text-link transition-colors duration-150 ease-out hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('viewProfile')}
        </PrefetchLink>
      </div>
    </article>
  );
}

/**
 * A chat just opened from the Feed with nothing written yet (design "Messages, new chat"):
 * their avatar, their name, and that this is where the conversation starts.
 */
export function ConversationStartIntro({ personId }: { personId: PersonId }) {
  const t = useTranslations('Messages.freshChat');
  const person = personOf(personId);
  return (
    <div className="m-auto flex max-w-[420px] animate-pop flex-col items-center gap-2 py-8 text-center">
      <Avatar initials={person.initials} tone={person.tone} photoUrl={person.photoUrl} size={72} />
      <h2 className="mt-1 text-h4 font-semibold text-fg">{person.name}</h2>
      <p className="text-body-sm text-fg-secondary">{t('body', { name: person.name })}</p>
    </div>
  );
}

type TextBodyWithPostProps = {
  post: SharedPostRef | undefined;
  /** Someone's profile it shares (live chats). */
  profile?: SharedProfileView | undefined;
  /** The partner's story it replies to. */
  story?: StoryReplyView | undefined;
  /** The reply's words: an emoji-only story reply shows large, without a bubble. */
  text?: string;
  isMine: boolean;
  /** False when the post was sent without a note: only the card shows. */
  showsBubble?: boolean;
  children: ReactNode;
};

/**
 * A message's bubble, with the post or profile it shares (if any) as a card above it, or the
 * story it replies to.
 */
export function TextBodyWithPost({
  post,
  profile,
  story,
  text = '',
  isMine,
  showsBubble = true,
  children,
}: TextBodyWithPostProps) {
  if (!post && !profile && !story) return <>{children}</>;
  const isBigEmoji = story !== undefined && isEmojiOnly(text);
  return (
    <div className={cn('flex flex-col gap-1.5', isMine ? 'items-end' : 'items-start')}>
      {post ? (
        post.card ? (
          <LiveSharedPostCard card={post.card} />
        ) : (
          <SharedPostCard postId={post.postId} />
        )
      ) : null}
      {profile ? <LiveSharedProfileCard card={profile} /> : null}
      {story ? <StoryReplyPreview story={story} isMine={isMine} /> : null}
      {isBigEmoji ? <BigEmoji text={text} /> : showsBubble ? children : null}
    </div>
  );
}
