'use client';

import { useTranslations } from 'next-intl';

import { useLegalDocuments } from '@/features/legal/hooks/use-legal';
import { lastUpdatedDay, newestPublishedAt } from '@/features/legal/lib/legal-format';
import { useSessionStore } from '@/stores/session-store';

import { useTwoStep } from '../../hooks/use-account';
import { useOwnPhoto, useOwnProgress } from '../../hooks/use-own-profile';
import { gmtOffset } from '../../lib/settings-model';
import type { MenuItemId } from '../../lib/sections';
import { useAccountSummary } from '../settings-frame';

/** How a tile's chip reads: its colour follows the design (green good, amber to do…). */
export type ChipTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';
export type Chip = { text: string; tone: ChipTone };

export type HomeSummary = {
  name: string;
  initials: string;
  email: string;
  planId: 'free' | 'plus';
  plan: string;
  photoUrl: string | null;
  completion: number | null;
  isEmailVerified: boolean;
  /** "London · GMT+0": the city of the saved timezone. */
  place: { name: string; offset: string } | null;
  /** From the account's two-step status; null until it is known (no chip, no notice). */
  isTwoStepOn: boolean | null;
  chips: Partial<Record<MenuItemId, Chip>>;
  /** Phones: the short state at the end of a row ("90%", "London", "Two-step off"). */
  values: Partial<Record<MenuItemId, Chip>>;
};

/**
 * What the Settings home shows about the signed-in candidate. Everything comes from what
 * the app already holds (the session, the shell and the saved onboarding answers); details
 * it doesn't have are left out, not guessed.
 */
export function useHomeSummary(): HomeSummary {
  const t = useTranslations('Settings.Home.chips');
  const summary = useAccountSummary();
  const { photoUrl, completion } = useOwnPhoto();
  const isEmailVerified = useSessionStore(
    (state) => state.session?.candidate.emailVerified ?? true,
  );
  const isTwoStepOn = useTwoStep().data?.enabled ?? null;
  const language = useTranslations('Settings.Language')('appValue');
  // The saved answers useOwnPhoto already loads (the same query, not another).
  const savedZone = useOwnProgress().data?.answers.location?.timezone ?? null;
  const place = savedZone
    ? { name: cityOf(savedZone), offset: gmtOffset(savedZone, new Date()) }
    : null;
  const words = summary.name.split(' ').filter(Boolean);
  const initials = `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  const termsUpdatedAt = newestPublishedAt(useLegalDocuments().data ?? []);

  const chips: Partial<Record<MenuItemId, Chip>> = {
    personal: isEmailVerified
      ? { text: t('emailVerified'), tone: 'success' }
      : { text: t('emailNotVerified'), tone: 'warning' },
    language: { text: language, tone: 'neutral' },
    plan: { text: summary.planName ?? t('plan', { plan: summary.planId }), tone: 'warning' },
    data: { text: t('dataSpeed'), tone: 'neutral' },
    delete: { text: t('deleteGrace'), tone: 'danger' },
    help: { text: t('replies', { plan: summary.planId }), tone: 'neutral' },
  };
  if (termsUpdatedAt)
    chips.terms = { text: t('updated', { date: lastUpdatedDay(termsUpdatedAt) }), tone: 'neutral' };
  if (completion !== null)
    chips.profile = { text: t('complete', { percent: completion }), tone: 'brand' };
  if (place)
    chips.location = {
      text: t('place', { place: place.name, offset: place.offset }),
      tone: 'neutral',
    };
  if (isTwoStepOn !== null)
    chips.security = isTwoStepOn
      ? { text: t('twoStepOn'), tone: 'success' }
      : { text: t('twoStepOff'), tone: 'warning' };

  const values: Partial<Record<MenuItemId, Chip>> = {
    language: chips.language,
    plan: chips.plan && { text: chips.plan.text, tone: 'neutral' },
  };
  if (completion !== null)
    values.profile = { text: t('percent', { percent: completion }), tone: 'neutral' };
  if (place) values.location = { text: place.name, tone: 'neutral' };
  if (chips.security) values.security = chips.security;

  return {
    name: summary.name,
    initials,
    email: summary.email,
    planId: summary.planId,
    plan: summary.plan,
    photoUrl,
    completion,
    isEmailVerified,
    place,
    isTwoStepOn,
    chips,
    values,
  };
}

/** "London" from "Europe/London", "New York" from "America/New_York". */
export function cityOf(timezone: string): string {
  return (timezone.split('/').at(-1) ?? timezone).replaceAll('_', ' ');
}

const BROWSERS: readonly [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

const SYSTEMS: readonly [RegExp, string][] = [
  [/Windows/, 'Windows'],
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** "Chrome" and "Windows" from a browser's user agent (unknown parts read "your browser"). */
export function describeDevice(userAgent: string): { browser: string; system: string } {
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? 'your browser';
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? 'this device';
  return { browser, system };
}
