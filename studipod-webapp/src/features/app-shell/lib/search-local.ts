'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { SETTINGS_SECTIONS, settingsHref } from '@/features/settings/lib/sections';

import { MAIN_GROUP, newSessionHref, SHELL_ROUTES, STUDY_GROUP, type NavId } from './navigation';
import type { SearchResult } from './search';

/** Pages the app links to. */
const PAGE_IDS: readonly Exclude<NavId, 'account'>[] = [
  ...MAIN_GROUP.items.map((item) => item.id),
  ...STUDY_GROUP.items.map((item) => item.id),
  'settings',
  'help',
].filter((id): id is Exclude<NavId, 'account'> => id !== 'account');

const PAGE_ICONS = Object.fromEntries(
  [...MAIN_GROUP.items, ...STUDY_GROUP.items].map((item) => [item.id, item.icon]),
);

/**
 * What Search finds on the device: the app's pages, your profile, Settings pages and a few
 * quick actions. Nothing here needs the server; Help articles come from the Help centre's
 * own search.
 */
export function useLocalSearchItems(): readonly SearchResult[] {
  const nav = useTranslations('Shell.Nav');
  const settings = useTranslations('Settings.Nav.items');
  const t = useTranslations('Shell.Search');
  return useMemo(() => {
    const pages: SearchResult[] = PAGE_IDS.map((id) => ({
      id: `page-${id}`,
      section: 'pages',
      label: nav(id),
      href: SHELL_ROUTES[id],
      icon: PAGE_ICONS[id] ?? (id === 'help' ? 'help' : 'settings'),
    }));
    const profile: SearchResult = {
      id: 'page-profile',
      section: 'pages',
      label: t('local.profile'),
      href: SHELL_ROUTES.profile,
      icon: 'user',
    };
    const settingsPages: SearchResult[] = SETTINGS_SECTIONS.map((section) => ({
      id: `settings-${section}`,
      section: 'pages',
      label: settings(section),
      subtitle: nav('settings'),
      href: settingsHref(section),
      icon: 'settings',
    }));
    const actions: SearchResult[] = [
      {
        id: 'action-book',
        section: 'actions',
        label: t('local.bookSession'),
        href: newSessionHref(),
        icon: 'calendar',
      },
      {
        id: 'action-availability',
        section: 'actions',
        label: t('local.addAvailability'),
        href: SHELL_ROUTES.availability,
        icon: 'clock',
      },
    ];
    return [...pages, profile, ...settingsPages, ...actions];
  }, [nav, settings, t]);
}
