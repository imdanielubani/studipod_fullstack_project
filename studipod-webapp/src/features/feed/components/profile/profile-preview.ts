/**
 * States a profile can be opened in with `?preview=` (design 20B · Feed, 10 · Profile), for
 * the ones the sample data can't reach on its own: loading, couldn't load, a closed account,
 * a blocked person, empty follower lists and collections, and the confirmations other
 * screens send (report sent, profile sent).
 */
export const PROFILE_PREVIEWS = [
  'none',
  'loading',
  'error',
  'unavailable',
  'blocked',
  'no-posts',
  'no-followers',
  'no-following',
  'empty',
  'saved',
  'report-sent',
  'profile-sent',
] as const;

export type ProfilePreview = (typeof PROFILE_PREVIEWS)[number];

export function parseProfilePreview(value: string | string[] | undefined): ProfilePreview {
  const raw = Array.isArray(value) ? value[0] : value;
  return PROFILE_PREVIEWS.find((entry) => entry === raw) ?? 'none';
}

/** How long the sample "loading" lasts after Try again. */
export const RETRY_DELAY_MS = 600;
