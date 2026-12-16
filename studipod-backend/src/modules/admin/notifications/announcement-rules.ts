import { NOTIFICATION_RULES as RULES } from '../../notifications/notifications.constants';

// Announcements: when the next one may go, and the push and email results per announcement.

export interface ChannelCounts {
  readonly delivered: number;
  readonly skipped: number;
  readonly failed: number;
}

export interface AnnouncementCounts {
  /** In-app notices created. */
  readonly inApp: number;
  readonly push: ChannelCounts;
  readonly email: ChannelCounts;
}

/** One row of the delivery log grouped by announcement, channel and status. */
export interface DeliveryCountRow {
  readonly id: string;
  readonly channel: string;
  readonly status: string;
  readonly n: number;
}

export function emptyCounts(): AnnouncementCounts {
  return {
    inApp: 0,
    push: { delivered: 0, skipped: 0, failed: 0 },
    email: { delivered: 0, skipped: 0, failed: 0 },
  };
}

/** When another announcement may be sent after the last one, or null when it may now. */
export function nextAnnouncementAt(lastConfirmedAt: Date | null, now: Date): Date | null {
  if (!lastConfirmedAt) return null;
  const next = new Date(lastConfirmedAt.getTime() + RULES.announcementIntervalMs);
  return next > now ? next : null;
}

/** Push and email counts per announcement. "sending" (waiting or retrying) counts as neither. */
export function announcementCounts(
  rows: readonly DeliveryCountRow[],
): Map<string, AnnouncementCounts> {
  const result = new Map<string, AnnouncementCounts>();
  for (const row of rows) {
    if (row.channel !== 'push' && row.channel !== 'email') continue;
    if (row.status !== 'delivered' && row.status !== 'skipped' && row.status !== 'failed') {
      continue;
    }
    const current = result.get(row.id) ?? emptyCounts();
    const channel = current[row.channel];
    result.set(row.id, {
      ...current,
      [row.channel]: { ...channel, [row.status]: channel[row.status] + Number(row.n) },
    });
  }
  return result;
}
