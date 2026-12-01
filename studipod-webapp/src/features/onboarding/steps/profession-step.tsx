'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SelectField, type SelectOption } from '@/components/ui/select-field';

import { loadOnboardingApi, type CatalogueItem } from '../api';
import type { StepProps } from '../components/onboarding-step-view';
import { ProfessionNoResults } from '../components/profession/profession-no-results';
import { useDebouncedValue } from '../components/profession/use-debounced-value';
import { StepFrame } from '../components/step-frame';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

/** Wait this long after the last keystroke before searching the catalogue. */
const SEARCH_DEBOUNCE_MS = 200;

function toOption(item: CatalogueItem): SelectOption {
  return { value: item.id, label: item.label, meta: item.meta, shortLabel: item.shortLabel };
}

/**
 * The saved profession may be outside the popular list the field opens with. The contract
 * has no lookup by id, so its label comes from the saved summary ("Medical doctor · …").
 */
function savedProfession(id: string | null, summary: string | undefined): CatalogueItem | null {
  if (!id || !summary) return null;
  const [label] = summary.split(' · ');
  return label ? { id, label } : null;
}

/**
 * Step 3 · Profession (design 11 · Onboarding). A searchable profession select backed by the
 * catalogue (popular professions first, then a search of the full list, with "Request it"
 * when nothing matches) and a plain Educational level select. Both are optional; the step
 * can be skipped.
 */
export function ProfessionStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Profession');
  const common = useTranslations('Onboarding.Common');
  const { save, skip, goBack, isSaving, hasError } = useSaveStep('profession');

  const saved = progress.answers.profession;
  const [professionId, setProfessionId] = useState<string | null>(saved?.professionId ?? null);
  const [chosen, setChosen] = useState<CatalogueItem | null>(() =>
    savedProfession(saved?.professionId ?? null, progress.summaries.profession),
  );
  const [educationLevelId, setEducationLevelId] = useState<string | null>(
    saved?.educationLevelId ?? null,
  );
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);

  const professions = useQuery({
    queryKey: onboardingKeys.catalogue('professions', debouncedQuery),
    queryFn: async () => (await loadOnboardingApi()).searchProfessions(debouncedQuery),
    staleTime: Number.POSITIVE_INFINITY,
    // Keep the previous results on screen while the next search loads, so the list doesn't flash.
    placeholderData: keepPreviousData,
  });

  const educationLevels = useQuery({
    queryKey: onboardingKeys.catalogue('education-levels'),
    queryFn: async () => (await loadOnboardingApi()).listEducationLevels(),
    staleTime: Number.POSITIVE_INFINITY,
  });

  const results = professions.data ?? [];
  // Keep the chosen profession in the list (with its tick) when the search is cleared.
  const professionItems =
    !debouncedQuery && chosen && !results.some((item) => item.id === chosen.id)
      ? [...results, chosen]
      : results;
  const professionOptions = professionItems.map(toOption);
  const educationOptions = (educationLevels.data ?? []).map(toOption);

  const chooseProfession = (id: string) => {
    setProfessionId(id);
    setChosen(professionItems.find((item) => item.id === id) ?? null);
  };

  return (
    <StepFrame
      title={t('title')}
      subtitle={t('subtitle')}
      primaryLabel={common('continue')}
      onPrimary={() => save({ professionId, educationLevelId })}
      isSaving={isSaving}
      hasSaveError={hasError}
      onBack={goBack}
      onSkip={skip}
    >
      <SelectField
        label={t('professionLabel')}
        placeholder={t('professionPlaceholder')}
        sheetTitle={t('professionSheetTitle')}
        closeLabel={common('close')}
        search="panel"
        searchPlaceholder={t('searchPlaceholder')}
        onQueryChange={setQuery}
        options={professionOptions}
        value={professionId}
        onChange={chooseProfession}
        error={professions.isError && !professions.data ? t('loadError') : undefined}
        renderNoResults={(typed) => <ProfessionNoResults query={typed} />}
      />
      <SelectField
        label={t('educationLabel')}
        placeholder={t('educationPlaceholder')}
        sheetTitle={t('educationSheetTitle')}
        closeLabel={common('close')}
        options={educationOptions}
        value={educationLevelId}
        onChange={setEducationLevelId}
        disabled={educationLevels.isPending}
        error={educationLevels.isError ? t('loadError') : undefined}
      />
      <p className="text-body-sm leading-5 text-fg-secondary md:leading-6">{t('helper')}</p>
    </StepFrame>
  );
}
