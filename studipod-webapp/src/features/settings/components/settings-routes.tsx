'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseSettingsPreview } from '../lib/sample-settings';
import type { SettingsSection } from '../lib/sections';
import { ContactSupport } from './help/contact-support';
import { HelpHome } from './help/help-views';
import { SettingsHome, SettingsSectionPage } from './settings-page';

/*
 * Settings and Help read their query in the browser, so each page is built once and served
 * static. Wrap each in <Suspense>.
 */

export function SettingsHomeRoute() {
  const preview = parseSettingsPreview(useRouteSearchParams().preview);
  return <SettingsHome key={preview} preview={preview} />;
}

export function SettingsSectionRoute({ section }: { section: SettingsSection }) {
  const preview = parseSettingsPreview(useRouteSearchParams().preview);
  return <SettingsSectionPage key={`${section}-${preview}`} section={section} preview={preview} />;
}

/** `/help?q=`: starts with that search. */
export function HelpHomeRoute() {
  const { q } = useRouteSearchParams();
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 100) ?? '';
  return <HelpHome query={query} />;
}

export function ContactSupportRoute() {
  const preview = parseSettingsPreview(useRouteSearchParams().preview);
  return <ContactSupport key={preview} preview={preview} />;
}
