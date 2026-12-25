import {
  PERMISSION_CATALOGUE,
  SENSITIVE_PERMISSION_KEYS,
  type PermissionKey,
} from './permission-catalogue';

/** One module of the Roles & permissions checklist. */
export interface PermissionGroupView {
  readonly key: string;
  readonly label: string;
  readonly permissions: readonly {
    readonly key: string;
    readonly description: string;
    readonly sensitive: boolean;
  }[];
}

/**
 * The sidebar module each permission area belongs to, in sidebar order. Areas not listed
 * (new ones) are shown after these, under their own name.
 */
const MODULES: readonly { key: string; label: string; areas: readonly string[] }[] = [
  { key: 'dashboard', label: 'Dashboard', areas: ['dashboard'] },
  { key: 'users', label: 'Users', areas: ['users'] },
  { key: 'examinations', label: 'Examinations', areas: ['exams'] },
  { key: 'matching', label: 'Matching', areas: ['matching'] },
  { key: 'bookings', label: 'Bookings', areas: ['bookings'] },
  { key: 'groups', label: 'Study groups', areas: ['groups'] },
  { key: 'analytics', label: 'Analytics', areas: ['analytics'] },
  { key: 'moderation', label: 'Moderation', areas: ['moderation'] },
  { key: 'feed', label: 'Feed', areas: ['feed'] },
  { key: 'support', label: 'Support', areas: ['tickets', 'help', 'support'] },
  { key: 'content', label: 'Content', areas: ['content', 'resources'] },
  { key: 'billing', label: 'Billing', areas: ['billing', 'plans'] },
  { key: 'video', label: 'Video', areas: ['video'] },
  { key: 'notifications', label: 'Notifications', areas: ['notifications'] },
  {
    key: 'admin-security',
    label: 'Admin & Security',
    areas: ['admins', 'security', 'audit', 'legal'],
  },
  { key: 'settings', label: 'Settings', areas: ['emails', 'settings'] },
];

const areaOf = (key: string): string => key.split('.')[0] ?? key;

const titleCase = (value: string): string =>
  value.charAt(0).toUpperCase() + value.slice(1).replace(/[_-]/g, ' ');

/** The catalogue grouped by sidebar module, for the role editor. */
export function permissionGroups(
  catalogue: readonly { key: string; description: string }[] = PERMISSION_CATALOGUE,
): PermissionGroupView[] {
  const groups = new Map<string, { key: string; label: string; keys: string[] }>();
  for (const module of MODULES) groups.set(module.key, { ...module, keys: [] });
  for (const permission of catalogue) {
    const area = areaOf(permission.key);
    const module = MODULES.find((m) => m.areas.includes(area));
    const groupKey = module?.key ?? area;
    const group = groups.get(groupKey) ?? { key: groupKey, label: titleCase(area), keys: [] };
    group.keys.push(permission.key);
    groups.set(groupKey, group);
  }
  const byKey = new Map(catalogue.map((permission) => [permission.key, permission]));
  return [...groups.values()]
    .filter((group) => group.keys.length > 0)
    .map((group) => ({
      key: group.key,
      label: group.label,
      permissions: group.keys.map((key) => ({
        key,
        description: byKey.get(key)?.description ?? key,
        sensitive: SENSITIVE_PERMISSION_KEYS.has(key as PermissionKey),
      })),
    }));
}
