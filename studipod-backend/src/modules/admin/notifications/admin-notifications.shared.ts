import type { NotificationGroup } from '../../notifications/notifications.constants';

/** Who last changed something, as the dashboard shows it. */
export interface ChangedBy {
  readonly id: string;
  readonly name: string;
}

interface AdminRow {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly displayName: string | null;
}

export const ADMIN_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  displayName: true,
} as const;

export function changedBy(admin: AdminRow | null | undefined): ChangedBy | null {
  if (!admin) return null;
  const name = admin.displayName?.trim() || `${admin.firstName} ${admin.lastName}`.trim();
  return { id: admin.id, name };
}

/** "daniel@studipod.com" → "d••••@studipod.com". */
export function maskAddress(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '••••';
  return `${email.slice(0, 1)}••••${email.slice(at)}`;
}

const DAY_MS = 86_400_000;

export const daysAgo = (days: number, now = new Date()): Date =>
  new Date(now.getTime() - days * DAY_MS);

/** Midnight UTC today. */
export function startOfToday(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** The group shown for an email that doesn't carry a notification. */
export const ACCOUNT_GROUP: NotificationGroup = 'account';
