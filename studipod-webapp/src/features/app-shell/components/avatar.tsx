'use client';

import { useState } from 'react';

import { cn } from '@/lib/utilities/cn';

import { ShellIcon } from './shell-icon';

const SIZES = {
  24: 'size-6 text-caption',
  28: 'size-7 text-caption',
  32: 'size-8 text-caption',
  36: 'size-9 text-body-md',
  40: 'size-10 text-body-md',
  44: 'size-11 text-body-md',
  48: 'size-12 text-body-md',
  64: 'size-16 text-h3',
  72: 'size-18 text-h4',
  96: 'size-24 text-h2',
} as const;

/** Avatar fills from the design (no semantic token: an initials palette). */
const TONES = {
  blue: 'bg-[#3b82f6]',
  rose: 'bg-[#f43f5e]',
  green: 'bg-[#16a34a]',
  brand: 'bg-action-primary',
  amber: 'bg-[#d97706]',
} as const;

export type AvatarTone = keyof typeof TONES;

type AvatarProps = {
  /** Initials; without them (no one signed in yet) a person glyph shows. */
  initials?: string;
  size: keyof typeof SIZES;
  tone?: AvatarTone;
  /** Their profile photo; the initials show when there is none or it fails to load. */
  photoUrl?: string | null;
  className?: string;
};

/** Round initials avatar. Decorative: the name always sits next to it or on its control. */
export function Avatar({ initials, size, tone = 'blue', photoUrl, className }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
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
        className={cn('shrink-0 rounded-full bg-subtle object-cover', SIZES[size], className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-medium text-on-brand select-none',
        SIZES[size],
        TONES[tone],
        className,
      )}
    >
      {initials ? initials : <ShellIcon name="user" size={Math.round(size / 2)} />}
    </span>
  );
}
