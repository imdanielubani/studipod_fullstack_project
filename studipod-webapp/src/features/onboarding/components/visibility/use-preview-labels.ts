'use client';

import { useQuery } from '@tanstack/react-query';

import { loadOnboardingApi, type OnboardingProgress } from '../../api';
import { onboardingKeys } from '../../hooks/use-onboarding';

export type PreviewLabels = {
  profession: string | null;
  educationLevel: string | null;
  region: string | null;
  countryShortName: string | null;
};

const CATALOGUE = { staleTime: Number.POSITIVE_INFINITY } as const;

/**
 * Catalogue labels for the "How others see you" card, from the saved answers' ids. Each is
 * `null` until it loads or when the answer is missing.
 */
export function usePreviewLabels(progress: OnboardingProgress): PreviewLabels {
  const { profession, location } = progress.answers;
  const professionId = profession?.professionId ?? null;
  const levelId = profession?.educationLevelId ?? null;
  const homeCountry = location?.homeCountry ?? null;

  const professionLabel = useQuery({
    ...CATALOGUE,
    queryKey: onboardingKeys.catalogue('profession-label', professionId),
    enabled: Boolean(professionId),
    queryFn: async () => {
      const api = await loadOnboardingApi();
      // There is no lookup by id: try the popular list, then search for the id's words.
      const popular = await api.searchProfessions('');
      const found = popular.find((item) => item.id === professionId);
      if (found) return found.label;
      const results = await api.searchProfessions((professionId ?? '').replace(/-/g, ' '));
      return results.find((item) => item.id === professionId)?.label ?? null;
    },
  });

  const levels = useQuery({
    ...CATALOGUE,
    queryKey: onboardingKeys.catalogue('education-levels'),
    enabled: Boolean(levelId),
    queryFn: async () => (await loadOnboardingApi()).listEducationLevels(),
  });

  const countries = useQuery({
    ...CATALOGUE,
    queryKey: onboardingKeys.catalogue('countries'),
    enabled: Boolean(homeCountry),
    queryFn: async () => (await loadOnboardingApi()).listCountries(),
  });

  const regions = useQuery({
    ...CATALOGUE,
    queryKey: onboardingKeys.catalogue('regions', homeCountry),
    enabled: Boolean(homeCountry),
    queryFn: async () => (await loadOnboardingApi()).listRegions(homeCountry ?? ''),
  });

  const level = levels.data?.find((item) => item.id === levelId);

  return {
    profession: professionLabel.data ?? null,
    educationLevel: level ? (level.shortLabel ?? level.label) : null,
    region: regions.data?.regions.find((item) => item.id === location?.regionId)?.name ?? null,
    countryShortName: countries.data?.find((item) => item.code === homeCountry)?.shortName ?? null,
  };
}
