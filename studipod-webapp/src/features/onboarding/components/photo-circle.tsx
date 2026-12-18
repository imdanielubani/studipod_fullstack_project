'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

type PhotoCircleProps = {
  /** Their profile photo; the fallback shows when there is none or it fails to load. */
  photoUrl: string | null | undefined;
  /** Size, colour and type of the round avatar. */
  className: string;
  style?: CSSProperties;
  /** The initials shown without a photo. */
  children: ReactNode;
};

/** A round avatar: the person's photo, else their initials. Decorative: the name is beside it. */
export function PhotoCircle({ photoUrl, className, style, children }: PhotoCircleProps) {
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
        className={cn(className, 'bg-subtle object-cover')}
      />
    );
  }
  return (
    <span aria-hidden className={className} style={style}>
      {children}
    </span>
  );
}
