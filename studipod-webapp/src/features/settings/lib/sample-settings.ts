import type { AvatarTone } from '@/features/app-shell/components/avatar';

/**
 * Settings & Help run on sample data until their services exist (UI only): nothing here is
 * sent anywhere. Values follow the design (Daniel Ubani, Final FRCA, London).
 */

/** Design states reachable with `?preview=` on any Settings page. */
export const SETTINGS_PREVIEWS = ['default', 'loading', 'error', 'empty', 'ready'] as const;
export type SettingsPreview = (typeof SETTINGS_PREVIEWS)[number];

export function parseSettingsPreview(value: string | string[] | undefined): SettingsPreview {
  const raw = Array.isArray(value) ? value[0] : value;
  return SETTINGS_PREVIEWS.find((preview) => preview === raw) ?? 'default';
}

/** How long a sample save or request "takes", so the busy state shows. */
export const SAMPLE_DELAY_MS = 600;

/** Error references shown with the failure states (design samples). */
export const SAVE_ERROR_REFERENCE = '3ST9-25';
export const SEND_ERROR_REFERENCE = 'SUP-4417';
export const SAMPLE_TICKET = '48213';

export const NAME_MAX = 50;
export const ABOUT_MAX = 300;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png'] as const;
export const PASSWORD_MIN = 10;
export const TWO_STEP_CODE = /^\d{6}$/;
/** Days a deleted account can still be restored by logging in. */
export const DELETION_GRACE_DAYS = 30;
/** Days a data export link keeps working. */
export const EXPORT_LINK_DAYS = 7;
export const UPCOMING_SESSIONS = 3;
/** Account deletion is confirmed by typing this word. */
export const DELETE_WORD = 'DELETE';

export const SAMPLE_EXAM = { name: 'Final FRCA', date: '2027-09-15' } as const;
export const SAMPLE_PASSWORD_CHANGED = '2026-09-12';
export const SAMPLE_TWO_STEP_KEY = 'K7QF 2M9L XW4C 8RTP';
export const PRIVACY_EMAIL = 'privacy@studipod.com';

// Profile catalogue -----------------------------------------------------------------------

export type Option = { id: string; label: string; meta?: string; shortLabel?: string };

export const CATEGORIES: readonly Option[] = [
  { id: 'medical', label: 'Medical' },
  { id: 'tech', label: 'Tech' },
  { id: 'art', label: 'Art' },
  { id: 'law', label: 'Law' },
  { id: 'business', label: 'Business & finance' },
];

// prettier-ignore
export const PROFESSIONS: readonly (Option & { categoryId: string })[] = [
  { id: 'medical-doctor', label: 'Medical doctor', categoryId: 'medical' },
  { id: 'nurse-midwife', label: 'Nurse or midwife', categoryId: 'medical' },
  { id: 'pharmacist', label: 'Pharmacist', categoryId: 'medical' },
  { id: 'dentist', label: 'Dentist', categoryId: 'medical' },
  { id: 'physiotherapist', label: 'Physiotherapist', categoryId: 'medical' },
  { id: 'paramedic', label: 'Paramedic', categoryId: 'medical' },
  { id: 'software-engineer', label: 'Software engineer', categoryId: 'tech' },
  { id: 'data-analyst', label: 'Data analyst or scientist', categoryId: 'tech' },
  { id: 'product-designer', label: 'Product designer (UX/UI)', categoryId: 'tech' },
  { id: 'product-manager', label: 'Product manager', categoryId: 'tech' },
  { id: 'cyber-security-analyst', label: 'Cyber security analyst', categoryId: 'tech' },
  { id: 'it-support-specialist', label: 'IT support specialist', categoryId: 'tech' },
  { id: 'devops-engineer', label: 'DevOps or cloud engineer', categoryId: 'tech' },
  { id: 'graphic-designer', label: 'Graphic designer', categoryId: 'art' },
  { id: 'illustrator', label: 'Illustrator or fine artist', categoryId: 'art' },
  { id: 'photographer', label: 'Photographer', categoryId: 'art' },
  { id: 'lawyer', label: 'Lawyer or solicitor', categoryId: 'law' },
  { id: 'barrister', label: 'Barrister', categoryId: 'law' },
  { id: 'accountant', label: 'Accountant', categoryId: 'business' },
  { id: 'financial-analyst', label: 'Financial analyst', categoryId: 'business' },
];

export const EDUCATION_LEVELS: readonly Option[] = [
  { id: 'secondary', label: 'Secondary school', shortLabel: 'Secondary school' },
  { id: 'a-level', label: 'A level or high school diploma', shortLabel: 'A level' },
  { id: 'diploma', label: 'Diploma or certificate', shortLabel: 'Diploma' },
  { id: 'bachelors', label: 'Bachelor’s degree', shortLabel: 'Bachelor’s degree' },
  {
    id: 'postgraduate',
    label: 'Postgraduate degree (Master’s or equivalent)',
    shortLabel: 'Postgraduate degree',
  },
  { id: 'doctorate', label: 'Doctorate', shortLabel: 'Doctorate' },
  { id: 'professional', label: 'Professional qualification', shortLabel: 'Professional' },
];

export const STUDY_LANGUAGES: readonly Option[] = [
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'French' },
  { id: 'es', label: 'Spanish' },
  { id: 'ar', label: 'Arabic' },
  { id: 'yo', label: 'Yoruba' },
  { id: 'ig', label: 'Igbo' },
];

export const SESSION_LENGTHS = [30, 45, 60, 90] as const;
export const PARTNER_LEVELS = ['similar', 'any'] as const;
export type PartnerLevel = (typeof PARTNER_LEVELS)[number];

export function professionsFor(categoryId: string) {
  return PROFESSIONS.filter((profession) => profession.categoryId === categoryId);
}

export const labelOf = (options: readonly Option[], id: string | null) =>
  options.find((option) => option.id === id)?.label ?? '';

// Location ------------------------------------------------------------------------------

export type Region = { id: string; name: string; timezone: string };
export type Country = { code: string; name: string; regions: readonly Region[] };

const region = (name: string, timezone: string): Region => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  timezone,
});
const regionsIn = (timezone: string, names: readonly string[]) =>
  names.map((name) => region(name, timezone));

/** The countries in the design's list; each region decides the timezone. */
export const COUNTRIES: readonly Country[] = [
  {
    code: 'GB',
    name: 'United Kingdom',
    regions: regionsIn('Europe/London', [
      'London',
      'South East',
      'East of England',
      'North West',
      'Scotland',
      'Wales',
      'Northern Ireland',
    ]),
  },
  {
    code: 'US',
    name: 'United States',
    regions: [
      region('New York', 'America/New_York'),
      region('Texas', 'America/Chicago'),
      region('Colorado', 'America/Denver'),
      region('California', 'America/Los_Angeles'),
      region('Alaska', 'America/Anchorage'),
      region('Hawaii', 'Pacific/Honolulu'),
    ],
  },
  {
    code: 'IE',
    name: 'Ireland',
    regions: regionsIn('Europe/Dublin', ['Dublin', 'Cork', 'Galway']),
  },
  {
    code: 'CA',
    name: 'Canada',
    regions: [
      region('Newfoundland and Labrador', 'America/St_Johns'),
      region('Nova Scotia', 'America/Halifax'),
      region('Ontario', 'America/Toronto'),
      region('Manitoba', 'America/Winnipeg'),
      region('Alberta', 'America/Edmonton'),
      region('British Columbia', 'America/Vancouver'),
    ],
  },
  {
    code: 'AU',
    name: 'Australia',
    regions: [
      region('New South Wales', 'Australia/Sydney'),
      region('Victoria', 'Australia/Melbourne'),
      region('Queensland', 'Australia/Brisbane'),
      region('South Australia', 'Australia/Adelaide'),
      region('Western Australia', 'Australia/Perth'),
    ],
  },
  {
    code: 'NG',
    name: 'Nigeria',
    regions: regionsIn('Africa/Lagos', ['Lagos', 'Federal Capital Territory', 'Rivers', 'Kano']),
  },
  {
    code: 'GH',
    name: 'Ghana',
    regions: regionsIn('Africa/Accra', ['Greater Accra', 'Ashanti', 'Western', 'Northern']),
  },
];

export function findCountry(code: string): Country {
  return COUNTRIES.find((country) => country.code === code) ?? COUNTRIES[0]!;
}

export function findRegion(country: Country, regionId: string): Region {
  return country.regions.find((entry) => entry.id === regionId) ?? country.regions[0]!;
}

/** Distinct timezones in a country (the list shows "6 timezones" or the single offset). */
export function timezonesOf(country: Country): string[] {
  return [...new Set(country.regions.map((entry) => entry.timezone))];
}

/** "GMT+0", "GMT+1", "GMT-5", "GMT+9:30" for a zone at a moment. */
export function gmtOffset(timezone: string, at: Date): string {
  const part = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, timeZoneName: 'shortOffset' })
    .formatToParts(at)
    .find((entry) => entry.type === 'timeZoneName')?.value;
  if (!part || part === 'GMT' || part === 'UTC') return 'GMT+0';
  return part.replace('UTC', 'GMT');
}

/** Whether the zone changes its clocks during the year. */
export function hasDaylightSaving(timezone: string, year: number): boolean {
  const january = gmtOffset(timezone, new Date(Date.UTC(year, 0, 1)));
  const july = gmtOffset(timezone, new Date(Date.UTC(year, 6, 1)));
  return january !== july;
}

/** "16:45" in a zone. */
export function clockIn(timezone: string, at: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);
}

// Dates -----------------------------------------------------------------------------------

const DAY_MS = 86_400_000;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** "Thu 26 Nov" or, with the year, "Thu 26 Nov 2026" (no commas, as in the design). */
export function formatDay(date: Date, { withYear = false, withWeekday = true } = {}): string {
  return (
    new Intl.DateTimeFormat('en-GB', {
      ...(withWeekday ? { weekday: 'short' as const } : {}),
      day: 'numeric',
      month: 'short',
      ...(withYear ? { year: 'numeric' as const } : {}),
    })
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      // Newer ICU writes "Sept"; the design uses three letters for every month.
      .map((part) => (part.type === 'month' ? part.value.slice(0, 3) : part.value))
      .join(' ')
  );
}

/** A local calendar day as ISO ("2026-12-05"). */
export function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** An ISO day ("2027-09-15") read as a local calendar day. */
export function parseDay(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00`);
}

export function examLabel(): string {
  return `${SAMPLE_EXAM.name} · ${formatDay(parseDay(SAMPLE_EXAM.date), {
    withYear: true,
    withWeekday: false,
  })}`;
}

// Security ------------------------------------------------------------------------------

export type Device = {
  id: string;
  name: string;
  /** In the toast: "Logged out of iPhone". */
  shortName: string;
  place: string;
  /** null: the device in use now. */
  lastActive: string | null;
};

export const DEVICES: readonly Device[] = [
  {
    id: 'chrome-mac',
    name: 'Chrome on macOS',
    shortName: 'Chrome',
    place: 'London',
    lastActive: null,
  },
  {
    id: 'iphone-app',
    name: 'StudiPod app on iPhone',
    shortName: 'iPhone',
    place: 'London',
    lastActive: 'today 08:12',
  },
  {
    id: 'edge-windows',
    name: 'Edge on Windows',
    shortName: 'Windows',
    place: 'London',
    lastActive: 'Mon 23 Nov',
  },
];

// People ----------------------------------------------------------------------------------

export type BlockedUser = {
  id: string;
  name: string;
  initials: string;
  tone: AvatarTone;
  blockedOn: string;
  /** Where the block came from; a report stays with the safety team after unblocking. */
  source: 'report' | 'messages';
};

export const BLOCKED_USERS: readonly BlockedUser[] = [
  {
    id: 'ben-turner',
    name: 'Ben Turner',
    initials: 'BT',
    tone: 'amber',
    blockedOn: '2026-11-26',
    source: 'report',
  },
  {
    id: 'sarah-kelly',
    name: 'Sarah Kelly',
    initials: 'SK',
    tone: 'brand',
    blockedOn: '2026-12-04',
    source: 'messages',
  },
];

export const firstNameOf = (name: string) => name.split(' ')[0] ?? name;

// Help ------------------------------------------------------------------------------------

export const SUPPORT_TOPICS = [
  'video',
  'sessions',
  'partners',
  'billing',
  'account',
  'messages',
  'exams',
  'other',
] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export const RELATED_SESSIONS: readonly Option[] = [
  { id: 'none', label: '' },
  { id: 'pharmacology', label: 'Pharmacology practice with Sarah Kelly · Thu 26 Nov, 19:00' },
  { id: 'physiology', label: 'Physiology SOE with Maya Thompson · Sun 29 Nov, 14:00' },
];

export const SUBJECT_MAX = 120;
export const MESSAGE_MAX = 2000;
