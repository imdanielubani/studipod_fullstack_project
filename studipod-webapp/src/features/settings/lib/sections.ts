import type { Route } from 'next';

import type { ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

/**
 * Pages whose design has no coloured banner: a line under the title instead, and their own
 * cards (Notifications and Plan & billing, designed after the banner redesign).
 */
export const UNBANNERED_SECTIONS = ['notifications', 'plan'] as const;
export type UnbanneredSection = (typeof UNBANNERED_SECTIONS)[number];

export function isUnbanneredSection(id: string): id is UnbanneredSection {
  return (UNBANNERED_SECTIONS as readonly string[]).includes(id);
}

/** Settings pages, in menu order. Each one lives at `/settings/<slug>`. */
export const SETTINGS_SECTIONS = [
  'personal',
  'profile',
  'location',
  'security',
  'connected',
  'standing',
  'notifications',
  'language',
  'privacy',
  'blocked',
  'plan',
  'data',
  'delete',
  'terms',
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

const SLUGS: Record<SettingsSection, string> = {
  personal: 'personal-information',
  profile: 'profile',
  location: 'location',
  security: 'security',
  connected: 'connected-accounts',
  standing: 'account-standing',
  notifications: 'notifications',
  language: 'language',
  privacy: 'privacy',
  blocked: 'blocked-users',
  plan: 'plan-and-billing',
  data: 'data',
  delete: 'delete-account',
  terms: 'terms',
};

export const SETTINGS_ROOT = SHELL_ROUTES.settings;
export const HELP_ROOT = SHELL_ROUTES.help;

export function settingsHref(section: SettingsSection): Route {
  return `${SETTINGS_ROOT}/${SLUGS[section]}` as Route;
}

/** The section for a `/settings/<slug>` segment, or null for an unknown one. */
export function sectionForSlug(slug: string): SettingsSection | null {
  return SETTINGS_SECTIONS.find((section) => SLUGS[section] === slug) ?? null;
}

export function slugForSection(section: SettingsSection): string {
  return SLUGS[section];
}

/** Links in the Settings menu that are not Settings pages. */
export type ExternalItem = 'help';
export type MenuItemId = SettingsSection | ExternalItem;

/** The colour of an item's icon badge (design: blue, slate, green, amber, rose or red). */
export type SettingsTone = 'brand' | 'neutral' | 'success' | 'warning' | 'accent' | 'danger';

export type MenuItem = {
  id: MenuItemId;
  href: Route;
  icon: ShellIconName;
  tone: SettingsTone;
  /** Opens another part of the app (named so for screen readers). */
  isElsewhere?: boolean;
  isDanger?: boolean;
};

export type MenuGroup = {
  id: 'account' | 'preferences' | 'planData' | 'help';
  items: readonly MenuItem[];
};

const section = (id: SettingsSection, icon: ShellIconName, tone: SettingsTone): MenuItem => ({
  id,
  href: settingsHref(id),
  icon,
  tone,
  ...(id === 'delete' ? { isDanger: true } : {}),
});

const HELP: MenuItem = { id: 'help', href: HELP_ROOT, icon: 'help', tone: 'brand' };

/**
 * Every Settings page, grouped as the design has them (Account, Preferences, Plan & data,
 * Help): the Settings home's tiles, the phone list and the side menu on desktop.
 */
export const SETTINGS_MENU: readonly MenuGroup[] = [
  {
    id: 'account',
    items: [
      section('profile', 'user', 'brand'),
      section('personal', 'user', 'neutral'),
      section('location', 'map-pin', 'success'),
      section('security', 'lock', 'warning'),
      section('connected', 'link', 'neutral'),
      section('standing', 'info', 'neutral'),
    ],
  },
  {
    id: 'preferences',
    items: [
      section('notifications', 'bell', 'accent'),
      section('language', 'globe', 'brand'),
      section('privacy', 'shield', 'success'),
      section('blocked', 'ban', 'danger'),
    ],
  },
  {
    id: 'planData',
    items: [
      section('plan', 'card', 'warning'),
      section('data', 'download', 'neutral'),
      section('delete', 'trash', 'danger'),
    ],
  },
  { id: 'help', items: [HELP, section('terms', 'book', 'neutral')] },
];

const ALL_ITEMS = SETTINGS_MENU.flatMap((group) => group.items);

/** The menu entry for an id (every section and link has one). */
export function menuItem(id: MenuItemId): MenuItem {
  const found = ALL_ITEMS.find((entry) => entry.id === id);
  if (!found) throw new Error(`No Settings menu item ${id}`);
  return found;
}

/**
 * The menu entry a path belongs to: every Help page belongs to Help & support, and the
 * Settings home itself to none.
 */
export function activeMenuItem(pathname: string): MenuItemId | null {
  if (pathname === HELP_ROOT || pathname.startsWith(`${HELP_ROOT}/`)) return 'help';
  if (pathname === SETTINGS_ROOT) return null;
  const slug = pathname.slice(SETTINGS_ROOT.length + 1).split('/')[0] ?? '';
  return sectionForSlug(slug);
}

/** Full-width pages under Plan & billing (compare plans, checkout, an invoice): no side menu. */
export function isPlanSubpage(pathname: string): boolean {
  return pathname.startsWith(`${settingsHref('plan')}/`);
}

/** Documents under Terms & privacy, each at `/settings/terms/<document>`. */
export const TERMS_DOCUMENTS = [
  'terms',
  'privacy',
  'cookies',
  'community',
  'acceptable-use',
] as const;
export type TermsDocument = (typeof TERMS_DOCUMENTS)[number];

export function isTermsDocument(value: string): value is TermsDocument {
  return (TERMS_DOCUMENTS as readonly string[]).includes(value);
}

export function termsDocumentHref(document: TermsDocument): Route {
  return `${settingsHref('terms')}/${document}` as Route;
}
