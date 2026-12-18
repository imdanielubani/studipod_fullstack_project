'use client';

import { useState } from 'react';

import { cn } from '@/lib/utilities/cn';

import type { FeedPerson, FeedTone } from '../lib/types';

/** Avatar fills from the Feed design (an initials palette with no semantic token). */
const TONES: Readonly<Record<FeedTone, string>> = {
  blue: 'bg-[#3b82f6]',
  brand: 'bg-[#2563eb]',
  green: 'bg-[#16a34a]',
  rose: 'bg-[#e11d48]',
  amber: 'bg-[#d97706]',
  navy: 'bg-[#1e40af]',
  slate: 'bg-[#475569]',
  violet: 'bg-[#7c3aed]',
  teal: 'bg-[#0f766e]',
  pink: 'bg-[#db2777]',
  royal: 'bg-[#1d4ed8]',
  crimson: 'bg-[#be123c]',
  cyan: 'bg-[#0e7490]',
};

/** Sizes in the design: 28 (comment box), 32 (reel rings), 40 (posts), 56 and up (profiles). */
const SIZES = {
  24: 'size-6 text-[10px] leading-3',
  28: 'size-7 text-caption',
  32: 'size-8 text-caption',
  36: 'size-9 text-caption',
  40: 'size-10 text-caption',
  44: 'size-11 text-body-sm',
  56: 'size-14 text-body-md',
  64: 'size-16 text-body-lg',
  80: 'size-20 text-h4',
  96: 'size-24 text-h3',
  128: 'size-32 text-h2',
} as const;

export type FeedAvatarSize = keyof typeof SIZES;

type FeedAvatarProps = {
  person: Pick<FeedPerson, 'initials' | 'tone'> & { photoUrl?: string | null };
  size: FeedAvatarSize;
  className?: string;
};

/**
 * Round avatar: their profile photo, or their initials when they have none or it fails to
 * load. Decorative: the person's name is always beside it or on its control.
 */
export function FeedAvatar({ person, size, className }: FeedAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoUrl = person.photoUrl ?? null;
  if (photoUrl && photoUrl !== failedUrl) {
    return (
      // A photo from the public storage bucket, already sized by the backend.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        aria-hidden
        loading="lazy"
        onError={() => setFailedUrl(photoUrl)}
        className={cn(
          'inline-block shrink-0 rounded-full bg-subtle object-cover',
          SIZES[size],
          className,
        )}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-medium text-white select-none',
        TONES[person.tone],
        SIZES[size],
        className,
      )}
    >
      {person.initials}
    </span>
  );
}
