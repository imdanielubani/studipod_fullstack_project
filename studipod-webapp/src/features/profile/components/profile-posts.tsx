'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import type { PostTone, ProfilePost } from '../lib/sample-profile';

const TONES: Record<PostTone, { card: string; mark: string }> = {
  success: { card: 'bg-success-bg text-success-fg', mark: 'text-icon-success' },
  warning: { card: 'bg-warning-bg text-warning-fg', mark: 'text-icon-warning' },
  brand: { card: 'bg-brand-soft text-info-fg', mark: 'text-icon-brand' },
  accent: { card: 'bg-[var(--color-brand-accent-soft)] text-[#9f1239]', mark: 'text-icon-accent' },
};

function PostTile({ post }: { post: ProfilePost }) {
  const t = useTranslations('Profile');
  if (post.kind === 'photo') {
    return (
      <figure className="relative aspect-square overflow-hidden bg-subtle">
        <Image
          src={post.src}
          alt={post.alt}
          fill
          sizes="(min-width: 1280px) 312px, (min-width: 768px) 33vw, 33vw"
          className="object-cover transition-transform duration-300 ease-out hover:scale-[1.03] motion-reduce:transition-none motion-reduce:hover:scale-100"
        />
        {post.isMultiple ? (
          <span className="absolute top-2 right-2 text-white drop-shadow md:top-3 md:right-3">
            <ShellIcon name="layers" size={20} />
            <span className="sr-only">{t('multiple')}</span>
          </span>
        ) : null}
      </figure>
    );
  }
  const tone = TONES[post.tone];
  return (
    <article
      className={cn('relative flex aspect-square flex-col overflow-hidden p-2.5 md:p-5', tone.card)}
    >
      <p className="text-body-sm font-semibold md:text-h4">
        <span className="md:hidden">{post.short}</span>
        <span className="max-md:hidden">{post.text}</span>
      </p>
      <span
        aria-hidden
        className={cn('absolute right-3 bottom-3 opacity-30 md:right-5 md:bottom-5', tone.mark)}
      >
        <ShellIcon name={post.icon} size={48} className="max-md:size-10" />
      </span>
    </article>
  );
}

/** Posts as a three-across grid of squares (design "Profile/Tile"), 4px apart (2px on phones). */
export function PostGrid({ posts, label }: { posts: readonly ProfilePost[]; label: string }) {
  return (
    <ul aria-label={label} className="grid enter-stagger grid-cols-3 gap-0.5 md:gap-1">
      {posts.map((post) => (
        <li key={post.id}>
          <PostTile post={post} />
        </li>
      ))}
    </ul>
  );
}
