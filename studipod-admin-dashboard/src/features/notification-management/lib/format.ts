import { format, isSameYear, isToday } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatCount, formatWhen, plural } from '@/features/moderation-management/lib/format';
import { formatClockAt } from '@/lib/clock';
import { isApiError } from '@/services/http/api-error';

import type {
  AnnouncementStatus,
  Channel,
  DeliveryRow,
  DeliveryStatus,
  NotificationGroup,
  TemplateRow,
} from '../api/contract';

export { formatCount, formatWhen, plural };

export const CHANNEL_LABELS: Record<Channel, string> = {
  email: 'Email',
  push: 'Push',
  inApp: 'In-app',
};

/** "email", "push", "in-app" inside a sentence. */
export const channelInSentence = (channel: Channel) => CHANNEL_LABELS[channel].toLowerCase();

export const isChannel = (value: string | null | undefined): value is Channel =>
  value === 'email' || value === 'push' || value === 'inApp';

const GROUP_LABELS: Record<NotificationGroup, string> = {
  messages: 'Messages',
  groups: 'Study groups',
  sessions: 'Sessions',
  partners: 'Partners',
  reminders: 'Reminders',
  announcements: 'Announcements',
  account: 'Account',
  updates: 'Updates',
  feed: 'Feed activity',
  resources: 'Resources',
};

/** A group's label; groups the backend adds later show as written, capitalised. */
export const groupLabel = (group: string) =>
  (GROUP_LABELS as Record<string, string>)[group] ?? group.charAt(0).toUpperCase() + group.slice(1);

/** A message's status pill: always on, on or off. */
export function templateBadge(row: Pick<TemplateRow, 'isAlwaysOn' | 'isEnabled'>): {
  label: string;
  tone: BadgeTone;
} {
  if (row.isAlwaysOn) return { label: 'Always on', tone: 'brand' };
  return row.isEnabled ? { label: 'On', tone: 'success' } : { label: 'Off', tone: 'neutral' };
}

export const DELIVERY_BADGES: Record<DeliveryStatus, { label: string; tone: BadgeTone }> = {
  sending: { label: 'Sending', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'success' },
  skipped: { label: 'Skipped', tone: 'neutral' },
  failed: { label: 'Failed', tone: 'danger' },
};

export const ANNOUNCEMENT_BADGES: Record<AnnouncementStatus, { label: string; tone: BadgeTone }> = {
  scheduled: { label: 'Scheduled', tone: 'brand' },
  queued: { label: 'Queued', tone: 'neutral' },
  sending: { label: 'Sending', tone: 'info' },
  sent: { label: 'Sent', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

/** "14 Aug 2026", or "Never" for a message still on the StudiPod wording. */
export function formatChanged(iso: string | null): string {
  return iso ? format(new Date(iso), 'd MMM yyyy') : 'Never';
}

/** "Changed 20 Oct" for the header badge ("Changed today" when it was today). */
export function changedBadge(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (isToday(date)) return 'Changed today';
  return `Changed ${format(date, isSameYear(date, new Date()) ? 'd MMM' : 'd MMM yyyy')}`;
}

const REASON_SENTENCES: Record<string, string> = {
  'turned-off-by-person': 'They turned these messages off',
  'turned-off-by-admin': 'It’s turned off in Templates',
  'quiet-hours': 'It waited for their quiet hours and was no longer useful',
  'no-device': 'They haven’t turned on push on any device',
  'not-set-up': 'Push isn’t set up on StudiPod yet',
  'safety-only': 'Their account is suspended or blocked, so they get safety messages only',
  'deletion-only': 'They asked to be deleted, so they get deletion messages only',
  'provider-error': 'The sending service didn’t answer',
  'invalid-address': 'The address doesn’t exist',
  'expired-subscription': 'Their browser stopped accepting push',
  'not-resendable': 'What it said isn’t kept, so it can’t be sent again',
  'in-digest': 'They chose a daily or weekly digest, so it goes in that email',
};

/** Why a message was skipped or failed, as a sentence. */
export function reasonSentence(reason: string | null): string {
  if (!reason) return 'No reason recorded';
  return REASON_SENTENCES[reason] ?? reason.replace(/-/g, ' ');
}

const NEXT_STEPS: Record<string, string> = {
  'invalid-address': 'They must change it when they sign in',
  'not-resendable': 'They can ask for a new one themselves',
  'expired-subscription': 'They turn push on again in Settings',
  'provider-error': 'Try again later',
};

/** What happens next for a failed message that can't be sent again from here. */
export const nextStep = (reason: string | null) =>
  (reason && NEXT_STEPS[reason]) ?? 'Nothing to do here';

/** "Once, 3:22 AM" or "3 times, last at 7:21 AM". */
export function triedLine(row: Pick<DeliveryRow, 'attempts' | 'lastTriedAt' | 'createdAt'>) {
  const time = formatClockAt(row.lastTriedAt ?? row.createdAt);
  if (row.attempts <= 1) return `Once, ${time}`;
  return `${formatCount(row.attempts)} times, last at ${time}`;
}

/** A request reference to quote, when the backend sent one. */
export const referenceOf = (error: unknown) => (isApiError(error) ? error.requestId : undefined);

/** "The sending service didn’t answer" style first line for a failed request. */
export function failureTitle(error: unknown): string {
  if (isApiError(error) && error.isNetworkError) return 'We couldn’t reach StudiPod';
  return 'The sending service didn’t answer';
}

/** "Try again. If it keeps happening, quote reference err_n10a3." */
export function failureDetail(error: unknown, lead = 'Try again.'): string {
  const reference = referenceOf(error);
  return reference ? `${lead} If it keeps happening, quote reference ${reference}.` : lead;
}
