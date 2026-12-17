'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { useOwnPhoto } from '@/features/settings/hooks/use-own-profile';
import { useAccountSummary } from '@/features/settings/components/settings-frame';
import {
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
import { useSessionStore } from '@/stores/session-store';

import {
  SAMPLE_FOLLOWERS,
  SAMPLE_FOLLOWING,
  SAMPLE_JOINED,
  SAMPLE_POSTS,
} from '../lib/sample-profile';

export type OwnProfile = {
  name: string;
  initials: string;
  photoUrl: string | null;
  /** "Medical doctor · Final FRCA". */
  studyLine: string | null;
  bio: string;
  /** "London, United Kingdom". */
  place: string | null;
  posts: number;
  followers: number;
  following: number;
  about: { id: string; label: string; value: string }[];
};

/**
 * Your profile as others see it, from what the app already holds: the session's name,
 * the saved photo and Settings' profile answers. Posts and followers are sample numbers
 * until posting is built.
 */
export function useOwnProfileView(): OwnProfile {
  const t = useTranslations('Profile.about');
  const summary = useAccountSummary();
  const { photoUrl } = useOwnPhoto();
  const profile = useSettingsStore((state) => state.profile);
  const location = useSettingsStore((state) => state.location);

  // The name and email come from the signed-in session, as on Settings.
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const seedFromSession = useSettingsStore((state) => state.seedFromSession);
  useEffect(() => {
    if (candidate) seedFromSession(candidate);
  }, [candidate, seedFromSession]);

  const words = summary.name.split(' ').filter(Boolean);
  const initials = `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  const profession = labelOf(PROFESSIONS, profile.professionId);
  const country = findCountry(location.countryCode);
  const region = findRegion(country, location.regionId);
  const place = `${region.name}, ${country.name}`;
  const joined = formatDay(parseDay(SAMPLE_JOINED), { withYear: true, withWeekday: false });

  const about = [
    { id: 'profession', label: t('profession'), value: profession },
    { id: 'exam', label: t('exam'), value: SAMPLE_EXAM.name },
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
      id: 'sessionLength',
      label: t('sessionLength'),
      value: t('sessionMinutes', { minutes: profile.sessionLength }),
    },
    {
      id: 'partnerLevel',
      label: t('partnerLevel'),
      value: t(`partnerLevels.${profile.partnerLevel}`),
    },
    { id: 'location', label: t('location'), value: place },
    { id: 'joined', label: t('joined'), value: joined },
  ].filter((row) => row.value);

  return {
    name: summary.name,
    initials,
    photoUrl,
    studyLine: [profession, SAMPLE_EXAM.name].filter(Boolean).join(' · ') || null,
    bio: profile.about,
    place,
    posts: SAMPLE_POSTS.length,
    followers: SAMPLE_FOLLOWERS,
    following: SAMPLE_FOLLOWING,
    about,
  };
}
