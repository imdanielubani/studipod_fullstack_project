'use client';

import { useTranslations } from 'next-intl';

import type { AboutContent } from '@/features/feed/components/profile/profile-about';
import { profileDetails } from '@/features/feed/components/profile/profile-data';
import { monthYear } from '@/features/feed/components/profile/use-person-about';
import { feedPerson, ME_ID } from '@/features/feed/lib/sample-feed';
import {
  CATEGORIES,
  EDUCATION_LEVELS,
  findCountry,
  findRegion,
  formatDay,
  labelOf,
  parseDay,
  PROFESSIONS,
  SAMPLE_EXAM,
  STUDY_LANGUAGES,
} from '@/features/settings/lib/sample-settings';
import { useSettingsStore } from '@/features/settings/lib/settings-store';

import { SAMPLE_JOINED } from '../lib/sample-profile';

/**
 * Your About tab (design "Your profile (about)"): your exam, subjects and weak areas, and the
 * details you keep in Settings, Profile and Location, so editing them changes this tab.
 */
export function useOwnAbout(): AboutContent {
  const t = useTranslations('Feed.PersonProfile.about');
  const profile = useSettingsStore((state) => state.profile);
  const location = useSettingsStore((state) => state.location);
  const country = findCountry(location.countryCode);
  const region = findRegion(country, location.regionId);
  const examDay = parseDay(SAMPLE_EXAM.date);
  const sample = profileDetails(feedPerson(ME_ID));

  const rows = [
    { id: 'category', label: t('category'), value: labelOf(CATEGORIES, profile.categoryId) },
    { id: 'profession', label: t('profession'), value: labelOf(PROFESSIONS, profile.professionId) },
    {
      id: 'education',
      label: t('education'),
      value: labelOf(EDUCATION_LEVELS, profile.educationId),
    },
    {
      id: 'language',
      label: t('language'),
      value: labelOf(STUDY_LANGUAGES, profile.studyLanguage),
    },
    {
      id: 'session',
      label: t('sessionLength'),
      value: t('sessionMinutes', { minutes: profile.sessionLength }),
    },
    { id: 'level', label: t('partnerLevel'), value: t(`partnerLevels.${profile.partnerLevel}`) },
    { id: 'location', label: t('location'), value: `${region.name}, ${country.name}` },
    { id: 'joined', label: t('joined'), value: monthYear(SAMPLE_JOINED) },
  ];

  return {
    exam: {
      name: SAMPLE_EXAM.name,
      sitting: {
        // The tile's month is a word in every date format ("SEP").
        month:
          formatDay(examDay, { withWeekday: false, format: 'weekday' })
            .split(' ')[1]
            ?.toUpperCase() ?? '',
        day: String(examDay.getDate()),
        date: formatDay(examDay, { withYear: true }),
      },
    },
    subjects: sample.subjects,
    weakAreas: sample.weakAreas,
    details: rows.filter((row) => row.value),
  };
}
