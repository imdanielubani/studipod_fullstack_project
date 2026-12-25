import type { Route } from 'next';

/**
 * Destinations used outside their own feature. Routes whose screens are not built yet
 * (Home, onboarding, marketing pages, Settings) are typed ahead of them and resolve to the
 * not-found page until then.
 */
export const ROUTES = {
  splash: '/',
  signUp: '/signup' as Route,
  login: '/login' as Route,
  verifyEmail: '/verify-email' as Route,
  forgotPassword: '/forgot-password' as Route,
  resetPassword: '/reset-password' as Route,
  accountRestored: '/account-restored' as Route,
  home: '/home' as Route,
  onboarding: '/onboarding' as Route,
  settingsData: '/settings/data' as Route,
  howItWorks: '/how-it-works' as Route,
  pricing: '/pricing' as Route,
  help: '/help' as Route,
  terms: '/legal/terms' as Route,
  privacy: '/legal/privacy' as Route,
} as const satisfies Record<string, Route>;

/** A legal document anyone can read, signed in or not: `/legal/<key>`. */
export function legalHref(key: string): Route {
  return `/legal/${encodeURIComponent(key)}` as Route;
}

/**
 * Help for visitors who aren't signed in (Log in, Sign up and their error messages): the
 * support email on How it works. Signed-in candidates use Help & support (`/help`).
 */
export const PUBLIC_HELP_HREF = '/how-it-works#help' as Route;

/** Public marketing site ("Go to studipod.com" after deleting an account). */
export const MARKETING_SITE_URL = 'https://studipod.com';

/** Reasons the Log in page can be opened with (`/login?reason=…`). */
export const LOGIN_REASONS = {
  sessionExpired: 'session-expired',
  signedOut: 'signed-out',
} as const;

/**
 * Where a candidate goes after logging in: onboarding until their profile set-up is done
 * (it is required before matching), otherwise the requested page or Home.
 */
export function afterLogInPath(
  candidate: { onboardingCompleted: boolean },
  next: string | null | undefined,
): Route {
  if (!candidate.onboardingCompleted) return ROUTES.onboarding;
  return safeNextPath(next) ?? ROUTES.home;
}

const REDIRECT_BASE = 'http://studipod.invalid';
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f\\]/;

/**
 * Only same-site paths are accepted as a post-login destination, so a crafted `next`
 * parameter cannot send the candidate to another site. The value is resolved the way the
 * browser would (which strips tabs and newlines), and anything that leaves the origin, or
 * contains control characters or backslashes, is refused.
 */
export function safeNextPath(next: string | null | undefined): Route | null {
  if (!next || !next.startsWith('/') || UNSAFE_CHARACTERS.test(next)) return null;
  let url: URL;
  try {
    url = new URL(next, REDIRECT_BASE);
  } catch {
    return null;
  }
  if (url.origin !== REDIRECT_BASE) return null;
  return `${url.pathname}${url.search}${url.hash}` as Route;
}
