/** Find partners' tabs (`?tab=`) and, in development mock mode, its design states (`?preview=`). */

/**
 * Design states reachable with `?preview=` in mock mode. The mock has a few made-up people;
 * `empty` shows Discover, My partners and Requests the way a new account sees them.
 */
export const PARTNERS_PREVIEWS = [
  'default',
  'empty',
  'loading',
  'error',
  'unverified',
  'limit',
  'no-timezone',
  'no-schedule',
  'no-exams',
] as const;
export type PartnersPreview = (typeof PARTNERS_PREVIEWS)[number];

export const PARTNERS_TABS = ['discover', 'partners', 'requests'] as const;
export type PartnersTab = (typeof PARTNERS_TABS)[number];

export function parsePreview(value: string | string[] | undefined | null): PartnersPreview {
  const raw = Array.isArray(value) ? value[0] : value;
  return (PARTNERS_PREVIEWS as readonly string[]).includes(raw ?? '')
    ? (raw as PartnersPreview)
    : 'default';
}

export function parseTab(value: string | string[] | undefined): PartnersTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return (PARTNERS_TABS as readonly string[]).includes(raw ?? '')
    ? (raw as PartnersTab)
    : 'discover';
}
