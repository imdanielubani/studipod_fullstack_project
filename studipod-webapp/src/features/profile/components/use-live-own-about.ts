'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import type { AboutContent, AboutRow } from '@/features/feed/components/profile/profile-about';
import type { ExamSitting } from '@/features/feed/components/profile/profile-links';
import { monthYear } from '@/features/feed/components/profile/use-person-about';
import { useProfileQuery } from '@/features/feed/hooks/use-feed-queries';
import { ME_ID } from '@/features/feed/lib/feed-people';
import { loadOnboardingApi, type OnboardingProgress } from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { placeFromSummary } from '@/features/settings/components/sections/profile-extras';
import { useOwnProgress } from '@/features/settings/hooks/use-own-profile';

const FOREVER = Number.POSITIVE_INFINITY;
const NO_COUNTRIES: readonly string[] = [];

/** The red date tile for "2027-09": SEP over 2027, with "September 2027" beside it. */
export function sittingOfMonth(month: string): ExamSitting | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(date);
  return {
    month: format({ month: 'short' }).slice(0, 3).toUpperCase(),
    day: match[1] ?? '',
    date: format({ month: 'long', year: 'numeric' }),
  };
}

/** The names behind the saved answers' ids, from the catalogue lists onboarding caches. */
function useAnswerLabels(progress: OnboardingProgress | undefined) {
  const answers = progress?.answers;
  const professionId = answers?.profession?.professionId ?? null;
  const countries = answers?.location?.countries ?? NO_COUNTRIES;
  const examId = answers?.exam?.exams[0]?.examId ?? null;
  const isReady = Boolean(progress);

  const profession = useQuery({
    queryKey: onboardingKeys.catalogue('profession', professionId),
    queryFn: async () => (await loadOnboardingApi()).getProfession(professionId ?? ''),
    enabled: isReady && Boolean(professionId),
    staleTime: FOREVER,
  });
  const categories = useQuery({
    queryKey: onboardingKeys.catalogue('profession-categories'),
    queryFn: async () => (await loadOnboardingApi()).listProfessionCategories(),
    enabled: isReady && Boolean(professionId),
    staleTime: FOREVER,
  });
  const levels = useQuery({
    queryKey: onboardingKeys.catalogue('education-levels'),
    queryFn: async () => (await loadOnboardingApi()).listEducationLevels(),
    enabled: isReady,
    staleTime: FOREVER,
  });
  const languages = useQuery({
    queryKey: onboardingKeys.catalogue('languages'),
    queryFn: async () => (await loadOnboardingApi()).listLanguages(),
    enabled: isReady,
    staleTime: FOREVER,
  });
  const exams = useQuery({
    queryKey: onboardingKeys.catalogue('exams', countries),
    queryFn: async () => (await loadOnboardingApi()).listExams(countries),
    enabled: isReady && examId !== null && countries.length > 0,
    staleTime: FOREVER,
  });

  const categoryId = profession.data?.categoryId ?? null;
  const levelId = answers?.profession?.educationLevelId ?? null;
  const languageCodes = answers?.['study-style']?.languages ?? [];
  // A label that can't load leaves its row out; the summary still names the exam.
  const examFromSummary = progress?.summaries.exam?.split(' · ')[0] ?? null;
  return {
    profession: profession.data?.label ?? null,
    category: categories.data?.find((item) => item.id === categoryId)?.label ?? null,
    education: levels.data?.find((item) => item.id === levelId)?.label ?? null,
    languages: languageCodes
      .map((code) => languages.data?.find((item) => item.code === code)?.name)
      .filter((name): name is string => Boolean(name)),
    exam:
      (examId ? exams.data?.find((item) => item.id === examId)?.name : null) ??
      (examFromSummary && !examFromSummary.startsWith('Requested') ? examFromSummary : null),
    isLoading: [profession, levels, languages, exams].some(
      (query) => query.fetchStatus === 'fetching' && query.isPending,
    ),
  };
}

export type LiveOwnAbout = {
  content: AboutContent | null;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
};

/**
 * Your About tab with the API: what you saved in onboarding and Settings (`GET /onboarding`
 * with the catalogue names) and when you joined, from your Feed profile.
 */
export function useLiveOwnAbout(enabled: boolean): LiveOwnAbout {
  const t = useTranslations('Feed.PersonProfile.about');
  const progress = useOwnProgress(enabled);
  const labels = useAnswerLabels(enabled ? progress.data : undefined);
  const profile = useProfileQuery(ME_ID, enabled);
  const joinedAt = profile.data?.joinedAt ?? '';

  const content = useMemo((): AboutContent | null => {
    const data = progress.data;
    if (!data) return null;
    const { answers } = data;
    const style = answers['study-style'];
    const sitting = sittingOfMonth(answers.exam?.exams[0]?.month ?? '');
    const rows: AboutRow[] = [
      { id: 'category', label: t('category'), value: labels.category ?? '' },
      { id: 'profession', label: t('profession'), value: labels.profession ?? '' },
      { id: 'education', label: t('education'), value: labels.education ?? '' },
      { id: 'language', label: t('language'), value: labels.languages.join(', ') },
      {
        id: 'session',
        label: t('sessionLength'),
        value: style ? t('sessionMinutes', { minutes: style.sessionMinutes }) : '',
      },
      {
        id: 'level',
        label: t('partnerLevel'),
        value: style ? t(`partnerLevels.${style.partnerLevel}`) : '',
      },
      {
        id: 'location',
        label: t('location'),
        value: placeFromSummary(data.summaries.location) ?? '',
      },
      {
        id: 'joined',
        label: t('joined'),
        value: joinedAt ? monthYear(joinedAt.slice(0, 10)) : '',
      },
    ];
    if (labels.exam && !sitting) rows.unshift({ id: 'exam', label: t('exam'), value: labels.exam });
    return {
      exam: labels.exam && sitting ? { name: labels.exam, sitting } : null,
      subjects: answers.subjects?.subjects ?? [],
      weakAreas: answers.subjects?.weakAreas ?? [],
      details: rows.filter((row) => row.value),
    };
  }, [progress.data, labels, joinedAt, t]);

  return {
    content: labels.isLoading ? null : content,
    isLoading: enabled && (progress.isPending || labels.isLoading),
    isError: progress.isError,
    retry: () => void progress.refetch(),
  };
}

export type LiveOwnHeader = {
  /** "Medical doctor · Final FRCA". */
  studyLine: string | null;
  bio: string;
  /** "London, United Kingdom". */
  place: string | null;
};

/** Your profile header's lines with the API: profession and exam, About you, and where you live. */
export function useLiveOwnHeader(enabled: boolean): LiveOwnHeader | null {
  const progress = useOwnProgress(enabled);
  const labels = useAnswerLabels(enabled ? progress.data : undefined);
  const data = progress.data;
  const studyLine = [labels.profession, labels.exam].filter(Boolean).join(' · ') || null;
  const bio = data?.answers.profession?.about ?? '';
  const place = placeFromSummary(data?.summaries.location);
  const hasData = enabled && Boolean(data);
  // One object while the lines stay the same, so the page's memo holds.
  return useMemo(
    () => (hasData ? { studyLine, bio, place } : null),
    [hasData, studyLine, bio, place],
  );
}
