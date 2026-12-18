'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { FeedHome } from './home/feed-home';
import { parseFeedPreview } from './home/feed-preview';
import {
  parseSearchTab,
  parseSuggestedPreview,
  parseSuggestionFilter,
} from './people/people-logic';
import { FeedSearch } from './people/search-page';
import { SuggestedForYou } from './people/suggested-page';
import { PostPage } from './post/post-page';
import { CollectionPage } from './profile/collection-page';
import { ConnectionsPage } from './profile/connections-page';
import { PersonProfilePage } from './profile/person-profile-page';
import { parseProfilePreview } from './profile/profile-preview';
import { parseReelsPreview, tabForLink } from './reels/reel-data';
import { ReelsPage } from './reels/reels-page';

/*
 * The Feed's pages read their query in the browser, so each page is built once and served
 * static (a tap never waits for the server to draw it). Wrap each in <Suspense>.
 */

/** `/feed`: `?preview=` shows a state from the design. */
export function FeedHomeRoute() {
  const preview = parseFeedPreview(useRouteSearchParams().preview);
  // Keyed so switching ?preview= starts that state fresh.
  return <FeedHome key={preview} preview={preview} />;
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
  const preview = parseReelsPreview(params.preview);
  const startReelId = typeof params.reel === 'string' ? params.reel : undefined;
  const focusCommentId =
    startReelId && typeof params.comment === 'string' ? params.comment : undefined;
  const tab = preview === 'partnersEmpty' ? 'partners' : tabForLink(params.tab, startReelId);
  return (
    // Keyed so switching tabs or ?preview= starts that list fresh.
    <ReelsPage
      key={`${tab}-${preview}`}
      tab={tab}
      preview={preview}
      startReelId={startReelId}
      focusCommentId={focusCommentId}
    />
  );
}

/** Feed search: `?q=` starts with a search, `?tab=people|posts` on a results tab. */
export function FeedSearchRoute() {
  const params = useRouteSearchParams();
  const query = (Array.isArray(params.q) ? params.q[0] : params.q) ?? '';
  return <FeedSearch initialQuery={query} initialTab={parseSearchTab(params.tab)} />;
}

/** Suggested for you: `?from=partners|everyone`, `?preview=loading|empty|error|edit`. */
export function SuggestedRoute() {
  const params = useRouteSearchParams();
  const preview = parseSuggestedPreview(params.preview);
  const filter = parseSuggestionFilter(params.from);
  // Keyed so switching ?preview= starts that state fresh.
  return <SuggestedForYou key={preview} preview={preview} filter={filter} />;
}

/** Someone's profile; `?preview=` shows a state from the design. */
export function PersonProfileRoute({ personId }: { personId: string }) {
  const preview = parseProfilePreview(useRouteSearchParams().preview);
  // Keyed so another person or ?preview= starts fresh.
  return <PersonProfilePage key={`${personId}-${preview}`} personId={personId} preview={preview} />;
}

/** One collection, yours or someone else's. */
export function CollectionRoute({
  personId,
  collectionId,
}: {
  personId: string;
  collectionId: string;
}) {
  const preview = parseProfilePreview(useRouteSearchParams().preview);
  return (
    <CollectionPage
      key={preview}
      personId={personId}
      collectionId={collectionId}
      preview={preview}
    />
  );
}

/** Phones: followers or following as a page. */
export function ConnectionsRoute({
  personId,
  list,
}: {
  personId: string;
  list: 'followers' | 'following';
}) {
  const preview = parseProfilePreview(useRouteSearchParams().preview);
  return <ConnectionsPage personId={personId} list={list} preview={preview} />;
}
