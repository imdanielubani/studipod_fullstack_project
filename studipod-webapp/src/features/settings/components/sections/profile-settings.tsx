'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type FormEvent } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { CustomLengthDialog } from '@/features/onboarding/components/study-style/custom-length-dialog';

import { isLiveProfile } from '../../hooks/use-own-profile';
import {
  CATEGORIES,
  EDUCATION_LEVELS,
  STUDY_LANGUAGES,
  examLabel,
  labelOf,
  professionsFor,
  type SettingsPreview,
} from '../../lib/sample-settings';
import { profileCompletion, useSettingsStore, type Profile } from '../../lib/settings-store';
import {
  FormActions,
  SaveErrorBanner,
  SettingsCard,
  useSaveFlow,
  useSettingsToast,
} from '../settings-ui';
import {
  AboutField,
  CompletionCard,
  ExamField,
  PartnerLevelField,
  SessionLengthField,
  toOptions,
} from './profile-fields';
import { useReturnToProfile } from '../../hooks/use-return-to-profile';
import {
  IdentityFields,
  ProfileShowsCard,
  StudyDetailsHeading,
  ViewProfileLink,
} from './profile-extras';
import { ProfilePhoto } from './profile-photo';
import { LiveProfileSettings } from './profile-settings-live';

type Draft = Omit<Profile, 'photoUrl'>;

const draftOf = ({ photoUrl: _photo, ...rest }: Profile): Draft => rest;

/**
 * Profile (design "Settings — profile"): how complete the card is, the photo, then what
 * partners see and match on. With an API everything is read from and saved to the
 * candidate's onboarding answers (`LiveProfileSettings`); the built-in sample keeps its
 * example values in memory.
 */
export function ProfileSettings({ preview }: { preview: SettingsPreview }) {
  return isLiveProfile() ? <LiveProfileSettings /> : <SampleProfileSettings preview={preview} />;
}

/** The built-in sample (no API): a chosen photo only previews in this browser. */
function SampleProfileSettings({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Profile');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const titleId = useId();
  const saved = useSettingsStore((state) => state.profile);
  const personal = useSettingsStore((state) => state.personal);
  const update = useSettingsStore((state) => state.update);
  const [draft, setDraft] = useState<Draft>(() => draftOf(saved));
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const [wasCleared, setWasCleared] = useState(false);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const returnToProfile = useReturnToProfile();
  const { isSaving, isError, save } = useSaveFlow({
    shouldFailFirst: preview === 'error',
    onSaved: () => {
      const clean = { ...draft, about: draft.about.trim() };
      update('profile', clean);
      setDraft(clean);
      setHasTriedSave(false);
      setWasCleared(false);
      returnToProfile();
    },
  });

  const initials = `${personal.firstName.charAt(0)}${personal.lastName.charAt(0)}`;
  const percent = profileCompletion(saved);
  const isPristine = JSON.stringify(draft) === JSON.stringify(draftOf(saved));
  const categoryLabel = labelOf(CATEGORIES, draft.categoryId);
  const professionError = hasTriedSave && !draft.professionId ? t('professionRequired') : null;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const choosePhoto = (file: File) => {
    if (saved.photoUrl) URL.revokeObjectURL(saved.photoUrl);
    update('profile', { photoUrl: URL.createObjectURL(file) });
    toast('settings-photo', t('photoAddedTitle'), t('photoAddedBody'));
  };
  const removePhoto = () => {
    if (saved.photoUrl) URL.revokeObjectURL(saved.photoUrl);
    update('profile', { photoUrl: null });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSave(true);
    if (!draft.professionId) return;
    save();
  };

  return (
    <div className="flex flex-col gap-4">
      {isError ? <SaveErrorBanner onRetry={save} isRetrying={isSaving} /> : null}

      {saved.photoUrl ? null : (
        <CompletionCard percent={percent} onAddPhoto={() => photoInputRef.current?.click()} />
      )}

      <SettingsCard
        title={t('title')}
        subtitle={t('subtitle')}
        titleId={titleId}
        aside={<ViewProfileLink />}
      >
        <ProfilePhoto
          photoUrl={saved.photoUrl}
          initials={initials}
          onChoose={choosePhoto}
          onRemove={removePhoto}
          inputRef={photoInputRef}
        />

        <form
          noValidate
          aria-labelledby={titleId}
          onSubmit={submit}
          className="flex flex-col gap-4 border-t border-line pt-4 md:gap-5 md:pt-5"
        >
          <IdentityFields />
          <AboutField value={draft.about} onChange={(about) => set('about', about)} />
          <StudyDetailsHeading />

          <div className="flex flex-col gap-4 @md:flex-row">
            <SelectField
              appearance="outline"
              label={t('category')}
              placeholder={t('category')}
              sheetTitle={t('category')}
              closeLabel={tc('close')}
              options={toOptions(CATEGORIES)}
              value={draft.categoryId}
              onChange={(categoryId) => {
                if (categoryId === draft.categoryId) return;
                setDraft((current) => ({ ...current, categoryId, professionId: null }));
                setWasCleared(true);
              }}
              className="@md:flex-1"
            />
            <SelectField
              appearance="outline"
              label={t('profession')}
              placeholder={t('professionPlaceholder')}
              sheetTitle={t('profession')}
              closeLabel={tc('close')}
              search="panel"
              searchPlaceholder={t('professionSearch')}
              renderNoResults={(query) => (
                <p className="px-3 py-2 text-body-sm text-fg-secondary">
                  {t('noProfessions', { query })}
                </p>
              )}
              options={toOptions(professionsFor(draft.categoryId))}
              value={draft.professionId}
              onChange={(professionId) => {
                set('professionId', professionId);
                setWasCleared(false);
              }}
              error={professionError}
              className="@md:flex-1"
            />
          </div>
          {wasCleared && !draft.professionId && !professionError ? (
            <p role="status" className="-mt-2 animate-fade-in text-caption text-warning-fg">
              {t('professionCleared', { category: categoryLabel })}
            </p>
          ) : null}

          <div className="flex flex-col gap-4 @md:flex-row">
            <SelectField
              appearance="outline"
              label={t('education')}
              placeholder={t('education')}
              sheetTitle={t('education')}
              closeLabel={tc('close')}
              options={toOptions(EDUCATION_LEVELS)}
              value={draft.educationId}
              onChange={(educationId) => set('educationId', educationId)}
              className="@md:flex-1"
            />
            <ExamField label={examLabel()} />
          </div>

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
              placeholder={t('studyLanguage')}
              sheetTitle={t('studyLanguage')}
              closeLabel={tc('close')}
              options={toOptions(STUDY_LANGUAGES)}
              value={draft.studyLanguage}
              onChange={(studyLanguage) => set('studyLanguage', studyLanguage)}
              className="@md:flex-1"
            />
            <PartnerLevelField
              value={draft.partnerLevel}
              onChange={(level) => set('partnerLevel', level)}
            />
          </div>

          <FormActions
            isSaving={isSaving}
            isPristine={isPristine}
            onCancel={() => {
              setDraft(draftOf(saved));
              setHasTriedSave(false);
              setWasCleared(false);
            }}
          />
        </form>
      </SettingsCard>

      <ProfileShowsCard />

      <CustomLengthDialog
        open={isCustomOpen}
        initialMinutes={draft.isCustomLength ? draft.sessionLength : null}
        onCancel={() => setIsCustomOpen(false)}
        onSave={(minutes) => {
          setDraft((current) => ({ ...current, sessionLength: minutes, isCustomLength: true }));
          setIsCustomOpen(false);
        }}
      />
    </div>
  );
}
