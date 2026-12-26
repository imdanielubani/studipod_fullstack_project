import { useFeedCache } from './feed-cache';
import type { FeedPerson, FeedPost } from './types';

/** The signed-in candidate's id on screen (the API's own id is mapped to it in api/adapt). */
export const ME_ID = 'me';

/** Someone the Feed hasn't loaded yet: shown by initials until their details arrive. */
function unknownPerson(id: string): FeedPerson {
  return {
    id,
    name: 'StudiPod member',
    initials: 'SM',
    tone: 'slate',
    profession: '',
    exam: '',
    bio: '',
    location: '',
    joined: '',
    relationship: 'none',
    postCount: 0,
    followerCount: 0,
    followingCount: 0,
  };
}

/** The person with this id, as loaded from the API (initials only until then). */
export function feedPerson(id: string): FeedPerson {
  return findFeedPerson(id) ?? unknownPerson(id);
}

/** The person with this id, if the Feed has loaded them. */
export function findFeedPerson(id: string): FeedPerson | undefined {
  return useFeedCache.getState().people[id];
}

/** The post with this id, if the Feed has loaded it. */
export function findPost(id: string): FeedPost | undefined {
  return useFeedCache.getState().posts[id];
}
