'use client';

import { CloudOff, ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { EmptyState, FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { formatCount, plural } from '../lib/format';

export type ReviewArea = 'posts' | 'reels' | 'comments' | 'photos';
/** Pages that show one thing: an item, a profile collection or a story. */
export type ItemPageArea = ReviewArea | 'collections' | 'stories';
export type FeedArea = ItemPageArea | 'access' | 'activity';

export const FEED_AREAS: Record<FeedArea, { label: string; href: Route }> = {
  posts: { label: 'Posts', href: '/feed/posts' as Route },
  reels: { label: 'Reels', href: '/feed/reels' as Route },
  comments: { label: 'Comments', href: '/feed/comments' as Route },
  photos: { label: 'Photos', href: '/feed/photos' as Route },
  collections: { label: 'Collections', href: '/feed/collections' as Route },
  stories: { label: 'Stories', href: '/feed/stories' as Route },
  access: { label: 'Posting access', href: '/feed/posting-access' as Route },
  activity: { label: 'Activity', href: '/feed/activity' as Route },
};

export const FEED_CRUMB = { label: 'Feed', href: '/feed/posts' };

export const areaCrumb = (area: FeedArea) => ({
  label: FEED_AREAS[area].label,
  href: FEED_AREAS[area].href,
});

export const itemHref = (area: ItemPageArea, id: string) =>
  `${FEED_AREAS[area].href}/${encodeURIComponent(id)}` as Route;

export const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;

/** Card body for a list state: fills the rest of the screen, centred. */
const STATE_BOX = cn('flex items-center justify-center px-5 pt-16 pb-20', FULL_STATE_HEIGHT);
const ENTER = 'animate-in slide-in-from-bottom-1 animation-duration-200 ease-ui-out';

export function StatusBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  return (
    <Badge tone={tone} showDot>
      {label}
    </Badge>
  );
}

/** "3 reports" in red, or a quiet "None". */
export function ReportsBadge({ count }: { count: number }) {
  return count > 0 ? (
    <Badge tone="danger" showDot>
      {plural(count, 'report')}
    </Badge>
  ) : (
    <Badge tone="neutral" showDot>
      None
    </Badge>
  );
}

/** "2 overdue" beside a page title, while reports are past their four-hour target. */
export function OverdueBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Badge tone="danger" showDot className="max-md:hidden">
      {formatCount(count)} overdue
    </Badge>
  );
}

/** The administrator can't see Feed (presentation only; the API checks too). */
export function NoFeedAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        className={ENTER}
        title="You don’t have access to this page"
        description="It needs the feed.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/** The list couldn't load: what still works, try again, or leave. */
export function FeedLoadError({
  title,
  description,
  onRetry,
  isRetrying,
}: {
  title: string;
  description: string;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={CloudOff}
        tone="danger"
        className={ENTER}
        title={title}
        description={description}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={onRetry}
              isLoading={isRetrying}
              loadingLabel="Trying again…"
            >
              Try again
            </Button>
            <Link href="/dashboard" className={buttonVariants({ variant: 'ghost' })}>
              Go to Dashboard
            </Link>
          </>
        }
      />
    </div>
  );
}
