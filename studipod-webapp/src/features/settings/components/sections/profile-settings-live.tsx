'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { loadOnboardingApi, type OnboardingProgress } from '@/features/onboarding/api';
import { CustomLengthDialog } from '@/features/onboarding/components/study-style/custom-length-dialog';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { isApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import { useOwnProgress, useSaveAnswers } from '../../hooks/use-own-profile';
import { detailsOf } from '../../hooks/use-profile-visibility';
import { useReturnToProfile } from '../../hooks/use-return-to-profile';
import {
  aboutProblem,
  changedParts,
  professionAnswerOf,
  profileDraftOf,
  studyStyleAnswerOf,
  type ProfileDraft,
} from '../../lib/profile-answers';
import { FormActions, SaveErrorBanner, SettingsSkeleton, useSettingsToast } from '../settings-ui';
import { LoadFailed } from './load-failed';
import {
  AboutField,
  ExamField,
  PartnerLevelField,
  SessionLengthField,
  useOpenProfessionsAfterCategory,
  toOptions,
} from './profile-fields';
import {
  NameField,
  PlaceField,
  ProfileFormCard,
  ProfileShowsCard,
  StudyDetailsHeading,
  placeFromSummary,
} from './profile-extras';
import { useLiveProfilePhoto } from './profile-photo-live';

const FOREVER = Number.POSITIVE_INFINITY;

/** Catalogue lists, shared with onboarding's steps (one cache). */
function useProfileCatalogue(savedProfessionId: string | null) {
  const categories = useQuery({
    queryKey: onboardingKeys.catalogue('profession-categories'),
    queryFn: async () => (await loadOnboardingApi()).listProfessionCategories(),
    staleTime: FOREVER,
  });
  const levels = useQuery({
    queryKey: onboardingKeys.catalogue('education-levels'),
    queryFn: async () => (await loadOnboardingApi()).listEducationLevels(),
    staleTime: FOREVER,
  });
  const languages = useQuery({
    queryKey: onboardingKeys.catalogue('languages'),
    queryFn: async () => (await loadOnboardingApi()).listLanguages(),
    staleTime: FOREVER,
  });
  const saved = useQuery({
    queryKey: onboardingKeys.catalogue('profession', savedProfessionId),
    queryFn: async () => (await loadOnboardingApi()).getProfession(savedProfessionId ?? ''),
    enabled: Boolean(savedProfessionId),
    staleTime: FOREVER,
  });
  const all = [categories, levels, languages, ...(savedProfessionId ? [saved] : [])];
  return {
    categories: categories.data ?? [],
    levels: levels.data ?? [],
    languages: languages.data ?? [],
    savedCategoryId: saved.data?.categoryId ?? null,
    isLoading: all.some((query) => query.isPending),
    isError: all.some((query) => query.isError),
    retry: () => all.forEach((query) => void query.refetch()),
  };
}

/**
 * Settings › Profile with an API: the photo (`PUT`/`DELETE /onboarding/photo`), profession,
 * education level and About you (`PUT /onboarding/steps/profession`), and session length,
 * study language and partner level (`PUT /onboarding/steps/study-style`). Nothing here is
 * sample data: while the answers load a skeleton shows, and if they can't, Try again.
 */
export function LiveProfileSettings() {
  const progress = useOwnProgress();
  const catalogue = useProfileCatalogue(progress.data?.answers.profession?.professionId ?? null);

  if (progress.isError || (progress.data && catalogue.isError)) {
    return (
      <LoadFailed
        onRetry={() => {
          if (progress.isError) void progress.refetch();
          catalogue.retry();
        }}
      />
    );
  }
  if (!progress.data || catalogue.isLoading) return <SettingsSkeleton />;
  return <ProfileForm progress={progress.data} catalogue={catalogue} />;
}

type Catalogue = ReturnType<typeof useProfileCatalogue>;

function ProfileForm({
  progress,
  catalogue,
}: {
  progress: OnboardingProgress;
  catalogue: Catalogue;
}) {
  const t = useTranslations('Settings.Profile');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const { completion, photo } = useLiveProfilePhoto(progress);
  const saveAnswers = useSaveAnswers('profile');
  const [savedCategory, setSavedCategory] = useState(catalogue.savedCategoryId);
  const saved = profileDraftOf(progress, savedCategory);
  const [draft, setDraft] = useState<ProfileDraft>(saved);
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isError, setIsError] = useState(false);
  const [serverAboutIssue, setServerAboutIssue] = useState(false);
  const [isCustomOpen, setIsCustomOpen] = useState(false);

  const professions = useQuery({
    queryKey: onboardingKeys.catalogue('professions', draft.categoryId, ''),
    queryFn: async () =>
      (await loadOnboardingApi()).searchProfessions('', draft.categoryId ?? undefined),
    enabled: Boolean(draft.categoryId),
    staleTime: FOREVER,
  });

  const changed = changedParts(draft, saved);
  const isPristine = !changed.profession && !changed.studyStyle;
  const about = aboutProblem(draft.about);
  const aboutError =
    hasTriedSave && about === 'html'
      ? t('aboutPlainText')
      : serverAboutIssue
        ? t('aboutRefused')
        : null;
  const professionError =
    hasTriedSave && draft.categoryId && !draft.professionId ? t('professionRequired') : null;
  const languageError =
    hasTriedSave && changed.studyStyle && !draft.studyLanguage ? t('studyLanguageRequired') : null;
  const professionList = useOpenProfessionsAfterCategory(
    draft.categoryId,
    Boolean(professions.data),
  );
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const categoryLabel =
    catalogue.categories.find((category) => category.id === draft.categoryId)?.label ?? '';
  const exam = detailsOf(progress).exam;

  const returnToProfile = useReturnToProfile();
  const save = async () => {
    const style = studyStyleAnswerOf(draft, progress.answers['study-style']);
    const answers = [
      ...(changed.profession
        ? [{ step: 'profession' as const, answer: professionAnswerOf(draft) }]
        : []),
      ...(changed.studyStyle && style ? [{ step: 'study-style' as const, answer: style }] : []),
    ];
    setIsSaving(true);
    setServerAboutIssue(false);
    try {
      const latest = await saveAnswers(answers);
      setIsError(false);
      setHasTriedSave(false);
      setSavedCategory(draft.categoryId);
      // The server's cleaned text (trimmed, tidy line breaks), so the form reads as saved.
      if (latest) setDraft(profileDraftOf(latest, draft.categoryId));
      toast('settings-saved', tc('savedTitle'), tc('savedBody'));
      returnToProfile();
    } catch (error) {
      // What was saved stays saved (the page shows the server's answers); the edits stay.
      const isAbout =
        isApiError(error) && error.fieldErrors.some((field) => field.field === 'about');
      setServerAboutIssue(isAbout);
      setIsError(!isAbout);
    } finally {
      setIsSaving(false);
    }
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    setHasTriedSave(true);
    if (about || (draft.categoryId && !draft.professionId)) return;
    if (changed.studyStyle && !draft.studyLanguage) return;
    if (isPristine) {
      toast('settings-saved', tc('savedTitle'), tc('savedBody'));
      returnToProfile();
      return;
    }
    void save();
  };

  const name = candidate ? `${candidate.firstName} ${candidate.lastName}`.trim() : '';

  return (
    <div className="flex flex-col gap-4 md:gap-0">
      {isError ? (
        <SaveErrorBanner onRetry={() => submit()} isRetrying={isSaving} reference={null} />
      ) : null}

      <ProfileFormCard completion={completion} onSubmit={submit}>
        {photo}
        <NameField name={name} />
        <AboutField
          value={draft.about}
          onChange={(text) => {
            set('about', text);
            setServerAboutIssue(false);
          }}
          error={aboutError}
        />
        <PlaceField place={placeFromSummary(progress.summaries.location)} />

        <StudyDetailsHeading />
        <SelectField
          appearance="outline"
          label={t('category')}
          placeholder={t('category')}
          sheetTitle={t('category')}
          closeLabel={tc('close')}
          options={toOptions(catalogue.categories)}
          value={draft.categoryId}
          onChange={(categoryId) => {
            if (categoryId === draft.categoryId) return;
            setDraft((current) => ({ ...current, categoryId, professionId: null }));
            professionList.openAfterChange();
          }}
        />
        <SelectField
          appearance="outline"
          label={t('profession')}
          triggerRef={professionList.triggerRef}
          placeholder={draft.categoryId ? t('professionPlaceholder') : t('categoryFirst')}
          sheetTitle={t('profession')}
          closeLabel={tc('close')}
          search="panel"
          searchPlaceholder={t('professionSearch')}
          renderNoResults={(query) => (
            <p className="px-3 py-2 text-body-sm text-fg-secondary">
              {t('noProfessions', { query })}
            </p>
          )}
          options={toOptions(professions.data ?? [])}
          value={draft.professionId}
          onChange={(professionId) => set('professionId', professionId)}
          disabled={!draft.categoryId}
          error={professionError}
        />
        {draft.categoryId !== saved.categoryId && !draft.professionId && !professionError ? (
          <p role="status" className="-mt-2 animate-fade-in text-caption text-warning-fg">
            {t('professionCleared', { category: categoryLabel })}
          </p>
        ) : null}
        <SelectField
          appearance="outline"
          label={t('education')}
          placeholder={t('educationPlaceholder')}
          sheetTitle={t('education')}
          closeLabel={tc('close')}
          options={toOptions(catalogue.levels)}
          value={draft.educationId}
          onChange={(educationId) => set('educationId', educationId)}
        />
        <ExamField label={exam || t('examNone')} />

        <SessionLengthField
          minutes={draft.sessionLength}
          isCustom={draft.isCustomLength}
          onPreset={(sessionLength) =>
            setDraft((current) => ({ ...current, sessionLength, isCustomLength: false }))
          }
          onOpenCustom={() => setIsCustomOpen(true)}
        />

        <div className="flex flex-col gap-4 @md:flex-row">
          <SelectField
            appearance="outline"
            label={t('studyLanguage')}
            placeholder={t('studyLanguagePlaceholder')}
            sheetTitle={t('studyLanguage')}
            closeLabel={tc('close')}
            options={catalogue.languages.map((language) => ({
              value: language.code,
              label: language.name,
            }))}
            value={draft.studyLanguage}
            onChange={(studyLanguage) => set('studyLanguage', studyLanguage)}
            error={languageError}
            className="@md:flex-1"
          />
          <PartnerLevelField
            value={draft.partnerLevel}
            onChange={(level) => set('partnerLevel', level)}
          />
        </div>

        <ProfileShowsCard />

        <FormActions
          placement="inCard"
          isSaving={isSaving}
          isPristine={isPristine}
          onCancel={() => {
            setDraft(saved);
            setHasTriedSave(false);
            setServerAboutIssue(false);
            setIsError(false);
          }}
        />
      </ProfileFormCard>

      <CustomLengthDialog
        open={isCustomOpen}
        initialMinutes={draft.sessionLength}
        isSheetOnPhone
        onCancel={() => setIsCustomOpen(false)}
        onSave={(minutes) => {
          setDraft((current) => ({ ...current, sessionLength: minutes, isCustomLength: true }));
          setIsCustomOpen(false);
        }}
      />
    </div>
  );
}
