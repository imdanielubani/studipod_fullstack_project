'use client';

import Image from 'next/image';
import { useState } from 'react';

import { cn } from '@/lib/utils';

type AvatarProps = {
  initials: string;
  /** The administrator's own profile photo; the initials stay as the fallback. */
  photoUrl?: string | null;
  size?: 'md' | 'lg';
  className?: string;
};

const sizes = {
  md: 'size-8 text-caption',
  lg: 'size-10 text-body-md',
} as const;

/**
 * Administrator avatar: their own profile photo when set, over their initials,
 * which show while it loads and if it fails. Decorative: pair it with the name.
 */
export function Avatar({ initials, photoUrl, size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-surface bg-brand-soft font-medium text-link select-none',
        sizes[size],
        className,
      )}
    >
      {initials}
      {/* A new URL is a new photo: the key restarts its loading state. */}
      {photoUrl ? <AvatarPhoto key={photoUrl} src={photoUrl} sizes="48px" /> : null}
    </span>
  );
}

/**
 * A photo filling its round parent. It fades in once loaded and disappears if
 * it cannot load, so the initials underneath stay visible.
 */
export function AvatarPhoto({ src, sizes: imageSizes }: { src: string; sizes: string }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading');
  if (state === 'failed') return null;
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={imageSizes}
      // Stored ready-sized (512px WebP) on our own storage; no resizing needed.
      unoptimized
      draggable={false}
      onLoad={() => setState('loaded')}
      onError={() => setState('failed')}
      className={cn(
        'object-cover transition-opacity duration-200 ease-ui-out',
        state === 'loaded' ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}

/** Up to two initials from a first and last name. */
export function initialsFromName(firstName: string, lastName: string): string {
  const initials = `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`;
  return initials.toUpperCase() || '?';
}
