import type { Permission, PermissionGroup } from '../api/contract';

export type HeldGroup = { key: string; label: string; permissions: Permission[] };

/**
 * The permissions held, grouped by console module in catalogue order. Keys the catalogue
 * doesn't know (added by a newer API) land in an "Other" group so nothing is hidden.
 */
export function groupHeld(
  groups: ReadonlyArray<PermissionGroup>,
  held: ReadonlyArray<string>,
): HeldGroup[] {
  const wanted = new Set(held);
  const known = new Set<string>();
  const result: HeldGroup[] = [];
  for (const group of groups) {
    const permissions = group.permissions.filter((p) => wanted.has(p.key));
    group.permissions.forEach((p) => known.add(p.key));
    if (permissions.length > 0) result.push({ key: group.key, label: group.label, permissions });
  }
  const unknown = held.filter((key) => !known.has(key));
  if (unknown.length > 0) {
    result.push({
      key: 'other',
      label: 'Other',
      permissions: unknown.map((key) => ({ key, description: key, sensitive: false })),
    });
  }
  return result;
}

/** Whether every, some or none of a group's permissions are chosen. */
export function groupState(
  group: PermissionGroup,
  chosen: ReadonlySet<string>,
): 'all' | 'some' | 'none' {
  const count = group.permissions.filter((p) => chosen.has(p.key)).length;
  if (count === 0) return 'none';
  return count === group.permissions.length ? 'all' : 'some';
}

/** Turns a whole module on (when not all are on) or off. Returns a new set. */
export function toggleGroup(group: PermissionGroup, chosen: ReadonlySet<string>): Set<string> {
  const next = new Set(chosen);
  const turnOn = groupState(group, chosen) !== 'all';
  for (const permission of group.permissions) {
    if (turnOn) next.add(permission.key);
    else next.delete(permission.key);
  }
  return next;
}

/** Turns one permission on or off. Returns a new set. */
export function togglePermission(key: string, chosen: ReadonlySet<string>): Set<string> {
  const next = new Set(chosen);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}
