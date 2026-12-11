'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SelectField, type SelectOption } from '@/components/ui/select-field';
import { TextAction } from '@/features/authentication/components/auth-parts';

import { loadOnboardingApi, type CatalogueItem } from '../api';
import type { StepProps } from '../components/onboarding-step-view';
import { ProfessionNoResults } from '../components/profession/profession-no-results';
import { RequestProfessionDialog } from '../components/profession/request-profession-dialog';
import { useDebouncedValue } from '../components/profession/use-debounced-value';
import { StepFrame } from '../components/step-frame';
import { useExitDraft } from '../hooks/use-exit-draft';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

/** Wait this long after the last keystroke before searching the catalogue. */
const SEARCH_DEBOUNCE_MS = 200;

function toOption(item: CatalogueItem): SelectOption {
  return { value: item.id, label: item.label, meta: item.meta, shortLabel: item.shortLabel };
}

/** Profession rows show the name only: the category is already chosen above. */
function toProfessionOption(item: CatalogueItem): SelectOption {
  return { value: item.id, label: item.label };
}

/**
 * Step 3 · Profession (design 11 · Onboarding). A Category select first (Medical, Tech, …),
 * then a searchable profession select with that category's professions (popular first, a
 * search within the category, and "Request it" when nothing matches), then a plain
 * Educational level select. All optional; the step can be skipped. A saved profession
 * brings back its category.
 */
export function ProfessionStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Profession');
  const common = useTranslations('Onboarding.Common');
  const { save, skip, goBack, isSaving, hasError } = useSaveStep('profession');

  const saved = progress.answers.profession;
  const savedId = saved?.professionId ?? null;
  const [professionId, setProfessionId] = useState<string | null>(savedId);
  const [chosen, setChosen] = useState<CatalogueItem | null>(null);
  /** Undefined until the candidate picks a category; until then the saved one is used. */
  const [pickedCategory, setPickedCategory] = useState<string | undefined>(undefined);
  const [educationLevelId, setEducationLevelId] = useState<string | null>(
    saved?.educationLevelId ?? null,
  );
  const [query, setQuery] = useState('');
  const [isRequestOpen, setIsRequestOpen] = useState(false);
  const debouncedQuery = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);

  const savedProfession = useQuery({
    queryKey: onboardingKeys.catalogue('profession', savedId),
    queryFn: async () => (await loadOnboardingApi()).getProfession(savedId ?? ''),
    enabled: savedId !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });

  const categories = useQuery({
    queryKey: onboardingKeys.catalogue('profession-categories'),
    queryFn: async () => (await loadOnboardingApi()).listProfessionCategories(),
    staleTime: Number.POSITIVE_INFINITY,
  });

  const categoryId = pickedCategory ?? savedProfession.data?.categoryId ?? null;

  const professions = useQuery({
    queryKey: onboardingKeys.catalogue('professions', categoryId, debouncedQuery),
    queryFn: async () =>
      (await loadOnboardingApi()).searchProfessions(debouncedQuery, categoryId ?? undefined),
    enabled: categoryId !== null,
    staleTime: Number.POSITIVE_INFINITY,
    // Keep the previous results on screen while the next search loads, so the list doesn't flash.
    placeholderData: keepPreviousData,
  });

  const educationLevels = useQuery({
    queryKey: onboardingKeys.catalogue('education-levels'),
    queryFn: async () => (await loadOnboardingApi()).listEducationLevels(),
    staleTime: Number.POSITIVE_INFINITY,
  });

  const savedItem =
    savedProfession.data && savedProfession.data.id === professionId
      ? { id: savedProfession.data.id, label: savedProfession.data.label }
      : null;
  const current = chosen ?? savedItem;
  const results = categoryId === null ? [] : (professions.data ?? []);
  // Keep the chosen profession in the list (with its tick) when the search is cleared.
  const professionItems =
    !debouncedQuery && current && !results.some((item) => item.id === current.id)
      ? [...results, current]
      : results;
  const categoryOptions = (categories.data ?? []).map((item) => ({
    value: item.id,
    label: item.label,
  }));
  const professionOptions = professionItems.map(toProfessionOption);
  const educationOptions = (educationLevels.data ?? []).map(toOption);
  const hasCategory = categoryId !== null;

  const chooseCategory = (id: string) => {
    if (id === categoryId) return;
    // A profession belongs to one category, so a new category starts the choice again.
    setPickedCategory(id);
    setProfessionId(null);
    setChosen(null);
    setQuery('');
  };

  const chooseProfession = (id: string) => {
    setProfessionId(id);
    setChosen(professionItems.find((item) => item.id === id) ?? null);
  };

  useExitDraft('profession', () =>
    professionId || educationLevelId ? { professionId, educationLevelId } : null,
  );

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
        label={t('categoryLabel')}
        placeholder={t('categoryPlaceholder')}
        sheetTitle={t('categorySheetTitle')}
        closeLabel={common('close')}
        options={categoryOptions}
        value={categoryId}
        onChange={chooseCategory}
        disabled={categories.isPending || (savedId !== null && savedProfession.isPending)}
        error={categories.isError ? t('loadError') : undefined}
      />
      <SelectField
        // A new category opens a fresh list (and search) for its professions.
        key={categoryId ?? 'none'}
        label={t('professionLabel')}
        placeholder={hasCategory ? t('professionPlaceholder') : t('professionNeedsCategory')}
        sheetTitle={t('professionSheetTitle')}
        closeLabel={common('close')}
        search="panel"
        searchPlaceholder={t('searchPlaceholder')}
        onQueryChange={setQuery}
        options={professionOptions}
        value={professionId}
        onChange={chooseProfession}
        disabled={!hasCategory}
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
      {/* The same place and wording as "Can't find your exam? Request it" on the exam step. */}
      <p className="inline-flex flex-wrap items-center gap-1 text-body-md text-fg-secondary">
        {t('cantFind')}
        <TextAction onClick={() => setIsRequestOpen(true)} className="text-body-md">
          {t('requestIt')}
        </TextAction>
      </p>
      <RequestProfessionDialog open={isRequestOpen} onClose={() => setIsRequestOpen(false)} />
    </StepFrame>
  );
}
