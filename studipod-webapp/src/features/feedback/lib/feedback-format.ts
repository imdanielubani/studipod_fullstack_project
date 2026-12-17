import { zoned } from '@/features/sessions/lib/session-mapper';
import { formatClock } from '@/lib/utilities/clock';

import type { FeedbackPartner } from '../api/contract';

/** "Sarah Kelly", "Sarah Kelly and Rahul Patel", "A, B and C": full names, always. */
export function namesOf(partners: readonly Pick<FeedbackPartner, 'fullName'>[]): string {
  const names = partners.map((partner) => partner.fullName);
  try {
    return new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

/** "Mon 30 Nov" and "8:00 PM" for an instant, in the device's time zone. */
export function dayAndTime(iso: string): { date: string; time: string } {
  const at = zoned(iso);
  return { date: at.label, time: formatClock(at.clock) };
}
