/** Find partners' tabs (`?tab=`). */

export const PARTNERS_TABS = ['discover', 'partners', 'requests'] as const;
export type PartnersTab = (typeof PARTNERS_TABS)[number];

export function parseTab(value: string | string[] | undefined): PartnersTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return (PARTNERS_TABS as readonly string[]).includes(raw ?? '')
    ? (raw as PartnersTab)
    : 'discover';
}
