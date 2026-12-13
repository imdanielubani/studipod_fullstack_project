export const GROUPS_TABS = ['mine', 'invitations', 'discover'] as const;
export type GroupsTab = (typeof GROUPS_TABS)[number];

/** `?tab=` from the address: `invitations` and `discover`; anything else is My groups. */
export function parseGroupsTab(value: string | string[] | undefined): GroupsTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'invitations' || raw === 'discover' ? raw : 'mine';
}
