'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Avatar } from '@/features/app-shell/components/avatar';
import { FeedAvatar } from '@/features/feed/components/feed-avatar';
import { postHref } from '@/features/feed/lib/feed-routes';
import { findFeedPerson, findPost } from '@/features/feed/lib/sample-feed';
import type { FeedMedia } from '@/features/feed/lib/types';
import { cn } from '@/lib/utilities/cn';

import { personOf, type PersonId } from '../lib/sample-messages';

const coverOf = (media: FeedMedia) => (media.kind === 'photo' ? media.src : media.poster);

/**
 * A Feed post shared in a message (design 20B · Feed, "Shared post in Messages"): who
 * posted it, its first photo, the start of the caption and View post, which opens it.
 */
export function SharedPostCard({ postId }: { postId: string }) {
  const t = useTranslations('Messages.sharedPost');
  const post = findPost(postId);
  const author = post ? findFeedPerson(post.authorId) : undefined;
  if (!post || !author) {
    return (
      <p className="w-[320px] max-w-full rounded-2xl border border-dashed border-line bg-subtle px-4 py-3 text-body-sm text-fg-tertiary italic">
        {t('unavailable')}
      </p>
    );
  }
  const cover = post.media[0];
  return (
    <article
      aria-label={t('label', { name: author.name })}
      className="flex w-[320px] max-w-full animate-enter flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left"
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <FeedAvatar person={author} size={28} />
        <p className="min-w-0 truncate text-body-md font-medium text-fg">{author.name}</p>
      </div>
      {cover ? (
        <Link
          href={postHref(post.id)}
          tabIndex={-1}
          aria-hidden
          className="relative block aspect-[16/9] bg-subtle"
        >
          <Image src={coverOf(cover)} alt="" fill sizes="320px" className="object-cover" />
        </Link>
      ) : null}
      <div className="flex flex-col gap-1 px-3 py-2.5">
        <p className="line-clamp-3 text-body-md text-fg">{post.caption}</p>
        <Link
          href={postHref(post.id)}
          aria-label={t('viewPostLabel', { name: author.name })}
          className="w-fit rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('viewPost')}
        </Link>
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
      <Avatar initials={person.initials} tone={person.tone} size={72} />
      <h2 className="mt-1 text-h4 font-semibold text-fg">{person.name}</h2>
      <p className="text-body-sm text-fg-secondary">{t('body', { name: person.name })}</p>
    </div>
  );
}

type TextBodyWithPostProps = { postId: string | undefined; isMine: boolean; children: ReactNode };

/** A message's bubble, with the post it shares (if any) as a card above it. */
export function TextBodyWithPost({ postId, isMine, children }: TextBodyWithPostProps) {
  if (!postId) return <>{children}</>;
  return (
    <div className={cn('flex flex-col gap-1.5', isMine ? 'items-end' : 'items-start')}>
      <SharedPostCard postId={postId} />
      {children}
    </div>
  );
}
