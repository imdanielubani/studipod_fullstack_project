'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';

import { usePrefetchOnIntent, withIntent } from '../hooks/use-prefetch-on-intent';

type PrefetchLinkProps = ComponentProps<typeof Link>;

/**
 * `<Link>` that also starts its page's first queries the moment a finger touches it (or a
 * mouse hovers, or the keyboard focuses it). The page itself is prefetched by Link as usual.
 */
export function PrefetchLink({
  onPointerEnter,
  onPointerDown,
  onFocus,
  ...props
}: PrefetchLinkProps) {
  const intent = usePrefetchOnIntent(typeof props.href === 'string' ? props.href : null);
  return (
    <Link
      {...props}
      onPointerEnter={withIntent(onPointerEnter, intent.onPointerEnter)}
      onPointerDown={withIntent(onPointerDown, intent.onPointerDown)}
      onFocus={withIntent(onFocus, intent.onFocus)}
    />
  );
}
