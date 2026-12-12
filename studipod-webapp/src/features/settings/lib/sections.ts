import type { Route } from 'next';

import type { ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

/** Settings pages, in menu order. Each one lives at `/settings/<slug>`. */
export const SETTINGS_SECTIONS = [
  'personal',
  'profile',
  'location',
  'security',
  'connected',
  'standing',
  'language',
  'privacy',
  'blocked',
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
  language: 'language',
  privacy: 'privacy',
  blocked: 'blocked-users',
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
export type ExternalItem = 'notifications' | 'plan' | 'help';
export type MenuItemId = SettingsSection | ExternalItem;

export type MenuItem = {
  id: MenuItemId;
  href: Route;
  icon: ShellIconName;
  /** Opens another part of the app (shown with ↗ on tablet and desktop). */
  isElsewhere?: boolean;
  isDanger?: boolean;
};

export type MenuGroup = {
  id: 'account' | 'preferences' | 'billing' | 'data' | 'billingAndData' | 'help';
  items: readonly MenuItem[];
};

const section = (id: SettingsSection, icon: ShellIconName): MenuItem => ({
  id,
  href: settingsHref(id),
  icon,
  ...(id === 'delete' ? { isDanger: true } : {}),
});

const NOTIFICATIONS: MenuItem = {
  id: 'notifications',
  href: SHELL_ROUTES.notifications,
  icon: 'bell',
  isElsewhere: true,
};
const PLAN: MenuItem = {
  id: 'plan',
  href: SHELL_ROUTES.subscription,
  icon: 'card',
  isElsewhere: true,
};
const HELP: MenuItem = { id: 'help', href: HELP_ROOT, icon: 'help' };

const ACCOUNT_ITEMS = [
  section('personal', 'user'),
  section('profile', 'search-user'),
  section('location', 'clock'),
  section('security', 'settings'),
  section('connected', 'check-circle'),
  section('standing', 'info'),
];
const PREFERENCE_ITEMS = [
  NOTIFICATIONS,
  section('language', 'book'),
  section('privacy', 'search-user'),
  section('blocked', 'x'),
];

/** Tablet and desktop: the list beside every Settings and Help page. */
export const SIDE_MENU: readonly MenuGroup[] = [
  { id: 'account', items: ACCOUNT_ITEMS },
  { id: 'preferences', items: PREFERENCE_ITEMS },
  { id: 'billing', items: [PLAN] },
  { id: 'data', items: [section('data', 'folder'), section('delete', 'trash')] },
  { id: 'help', items: [HELP, section('terms', 'book')] },
];

/** Phones: the Settings page itself is this list (billing and data share a group). */
export const PHONE_MENU: readonly MenuGroup[] = [
  { id: 'account', items: ACCOUNT_ITEMS },
  { id: 'preferences', items: PREFERENCE_ITEMS },
  {
    id: 'billingAndData',
    items: [PLAN, section('data', 'folder'), section('delete', 'trash')],
  },
  { id: 'help', items: [HELP, section('terms', 'book')] },
];

/**
 * The menu entry a path belongs to: `/settings` itself is Personal information on tablet
 * and desktop, and every Help page belongs to Help & support.
 */
export function activeMenuItem(pathname: string): MenuItemId | null {
  if (pathname === HELP_ROOT || pathname.startsWith(`${HELP_ROOT}/`)) return 'help';
  if (pathname === SETTINGS_ROOT) return 'personal';
  const slug = pathname.slice(SETTINGS_ROOT.length + 1).split('/')[0] ?? '';
  return sectionForSlug(slug);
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
