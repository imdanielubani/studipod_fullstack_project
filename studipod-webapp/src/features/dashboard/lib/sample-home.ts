import type { AvatarTone } from '@/features/app-shell/components/avatar';
import type { ShellIconName } from '@/features/app-shell/components/shell-icon';

/**
 * Example Home content from the layout patterns. The real Home (design 12) replaces this
 * once its data exists; nothing here comes from an API.
 */
export const SAMPLE_EXAM = { name: 'Final FRCA', date: '2027-09-15' } as const;

export type HomeTile = {
  id: 'sessions' | 'practice' | 'unread' | 'upcoming';
  icon: ShellIconName;
  value: string;
  values: Record<string, string | number>;
};

export const SAMPLE_TILES: readonly HomeTile[] = [
  { id: 'sessions', icon: 'video', value: '3', values: { goal: 4 } },
  { id: 'practice', icon: 'clock', value: '1', values: { hours: 1 } },
  { id: 'unread', icon: 'message', value: '3', values: { count: 2 } },
  { id: 'upcoming', icon: 'calendar', value: '3', values: { time: '19:00' } },
];

export const SAMPLE_NEXT_SESSION = {
  partner: { name: 'Sarah K.', initials: 'SK', tone: 'rose' as AvatarTone },
  opensAt: '18:50',
};

export type SamplePartner = {
  id: string;
  name: string;
  initials: string;
  tone: AvatarTone;
  meta: string;
  match: number;
  reasons: readonly string[];
};

export const SAMPLE_PARTNERS: readonly SamplePartner[] = [
  {
    id: 'in',
    name: 'Ifeoma N.',
    initials: 'IN',
    tone: 'green',
    meta: 'Medical doctor · Birmingham',
    match: 93,
    reasons: [
      'Same exam: Final FRCA',
      'Free Tue & Thu evenings, like you',
      'Strong in Physics — your weak area',
    ],
  },
  {
    id: 'tw',
    name: 'Tom W.',
    initials: 'TW',
    tone: 'brand',
    meta: 'Medical doctor · Bristol',
    match: 90,
    reasons: ['Same exam: Final FRCA', 'Free weekend mornings', 'Also revising Pharmacology'],
  },
  {
    id: 'hl',
    name: 'Hannah L.',
    initials: 'HL',
    tone: 'rose',
    meta: 'Medical doctor · Glasgow',
    match: 87,
    reasons: ['Same exam: Final FRCA', 'Same profession', 'Prefers 60-minute sessions'],
  },
];

export const SAMPLE_PROFILE_COMPLETION = 90;
export const SAMPLE_PLAN_RESET = '1 Dec';

const DAY_MS = 86_400_000;

/** Whole days from today until an ISO date (never negative). */
export function daysUntil(isoDate: string, now: Date = new Date()): number {
  const target = Date.parse(`${isoDate}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(Math.round((target - today) / DAY_MS), 0);
}

export type DayPart = 'morning' | 'afternoon' | 'evening';

export function dayPart(hour: number): DayPart {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}
