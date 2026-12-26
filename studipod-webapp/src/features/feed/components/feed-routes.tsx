'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { FeedHome } from './home/feed-home';
import { parseSearchTab } from './people/people-logic';
import { FeedSearch } from './people/search-page';
import { SuggestedForYou } from './people/suggested-page';
import { PostPage } from './post/post-page';
import { CollectionPage } from './profile/collection-page';
import { ConnectionsPage } from './profile/connections-page';
import { PersonProfilePage } from './profile/person-profile-page';
import { tabForLink } from './reels/reel-data';
import { ReelsPage } from './reels/reels-page';

/*
 * The Feed's pages read their query in the browser, so each page is built once and served
 * static (a tap never waits for the server to draw it). Wrap each in <Suspense>.
 */

/** `/feed`. */
export function FeedHomeRoute() {
  return <FeedHome />;
}

/** `/feed/posts/:id`: `?comment=` scrolls to that comment and highlights it. */
export function PostRoute({ postId }: { postId: string }) {
  const { comment } = useRouteSearchParams();
  return (
    <PostPage postId={postId} focusCommentId={typeof comment === 'string' ? comment : undefined} />
  );
}

/**
 * `/feed/reels`: `?tab=partners` for partners' reels; `?reel=` (copied links) starts at that
 * reel, in whichever list has it; with `&comment=` (notifications) its comments open there.
 */
export function ReelsRoute() {
  const params = useRouteSearchParams();
  const startReelId = typeof params.reel === 'string' ? params.reel : undefined;
  const focusCommentId =
    startReelId && typeof params.comment === 'string' ? params.comment : undefined;
  const tab = tabForLink(params.tab, startReelId);
  return (
    // Keyed so switching tabs starts that list fresh.
    <ReelsPage key={tab} tab={tab} startReelId={startReelId} focusCommentId={focusCommentId} />
  );
}

/** Feed search: `?q=` starts with a search, `?tab=people|posts` on a results tab. */
export function FeedSearchRoute() {
  const params = useRouteSearchParams();
  const query = (Array.isArray(params.q) ? params.q[0] : params.q) ?? '';
  return <FeedSearch initialQuery={query} initialTab={parseSearchTab(params.tab)} />;
}

/** Suggested for you. */
export function SuggestedRoute() {
  return <SuggestedForYou />;
}

/** Someone's profile. */
export function PersonProfileRoute({ personId }: { personId: string }) {
  // Keyed so another person starts fresh.
  return <PersonProfilePage key={personId} personId={personId} />;
}

/** One collection, yours or someone else's. */
export function CollectionRoute({
  personId,
  collectionId,
}: {
  personId: string;
  collectionId: string;
}) {
  return <CollectionPage personId={personId} collectionId={collectionId} />;
}

/** Phones: followers or following as a page. */
export function ConnectionsRoute({
  personId,
  list,
}: {
  personId: string;
  list: 'followers' | 'following';
}) {
  return <ConnectionsPage personId={personId} list={list} />;
}
