'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { CustomLengthDialog } from '@/features/onboarding/components/study-style/custom-length-dialog';
import { cn } from '@/lib/utilities/cn';

import {
  ABOUT_MAX,
  CATEGORIES,
  EDUCATION_LEVELS,
  PARTNER_LEVELS,
  SESSION_LENGTHS,
  STUDY_LANGUAGES,
  examLabel,
  labelOf,
  professionsFor,
  type Option,
  type PartnerLevel,
  type SettingsPreview,
} from '../../lib/sample-settings';
import { profileCompletion, useSettingsStore, type Profile } from '../../lib/settings-store';
import {
  FormActions,
  Hint,
  SaveErrorBanner,
  SettingsCard,
  TextButton,
  useSaveFlow,
  useSettingsToast,
} from '../settings-ui';
import { ProfilePhoto } from './profile-photo';

type Draft = Omit<Profile, 'photoUrl'>;
const CUSTOM = 'custom';

const draftOf = ({ photoUrl: _photo, ...rest }: Profile): Draft => rest;

const toOptions = (options: readonly Option[]) =>
  options.map((option) => ({
    value: option.id,
    label: option.label,
    shortLabel: option.shortLabel,
  }));

/**
 * Profile (design "Settings — profile"): how complete the card is, the photo, then what
 * partners see and match on. Changing category clears the profession, so the candidate
 * picks one from the new category.
 */
export function ProfileSettings({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Profile');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const titleId = useId();
  const sessionLabelId = useId();
  const partnerLabelId = useId();
  const saved = useSettingsStore((state) => state.profile);
  const personal = useSettingsStore((state) => state.personal);
  const update = useSettingsStore((state) => state.update);
  const [draft, setDraft] = useState<Draft>(() => draftOf(saved));
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const [wasCleared, setWasCleared] = useState(false);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const { isSaving, isError, save } = useSaveFlow({
    shouldFailFirst: preview === 'error',
    onSaved: () => {
      const clean = { ...draft, about: draft.about.trim() };
      update('profile', clean);
      setDraft(clean);
      setHasTriedSave(false);
      setWasCleared(false);
    },
  });

  const initials = `${personal.firstName.charAt(0)}${personal.lastName.charAt(0)}`;
  const percent = profileCompletion(saved);
  const isPristine = JSON.stringify(draft) === JSON.stringify(draftOf(saved));
  const categoryLabel = labelOf(CATEGORIES, draft.categoryId);
  const professionError = hasTriedSave && !draft.professionId ? t('professionRequired') : null;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const setPhoto = (photoUrl: string | null) => {
    update('profile', { photoUrl });
    if (photoUrl) toast('settings-photo', t('photoAddedTitle'), t('photoAddedBody'));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSave(true);
    if (!draft.professionId) return;
    save();
  };

  const sessionOptions = [
    ...SESSION_LENGTHS.map((minutes) => ({
      value: String(minutes),
      label: t('minutes', { minutes }),
    })),
    { value: CUSTOM, label: t('custom') },
  ];

  return (
    <div className="flex flex-col gap-4">
      {isError ? <SaveErrorBanner onRetry={save} isRetrying={isSaving} /> : null}

      {saved.photoUrl ? null : (
        <CompletionCard percent={percent} onAddPhoto={() => photoInputRef.current?.click()} />
      )}

      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
        <ProfilePhoto
          photoUrl={saved.photoUrl}
          initials={initials}
          onChange={setPhoto}
          inputRef={photoInputRef}
        />

        <form
          noValidate
          aria-labelledby={titleId}
          onSubmit={submit}
          className="flex flex-col gap-4 border-t border-line pt-4 md:gap-5 md:pt-5"
        >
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
            <div className="flex flex-col gap-1.5 @md:flex-1">
              <TextField
                appearance="outline"
                label={t('exam')}
                value={examLabel()}
                readOnly
                disabled
              />
              <Hint>
                {t('examHintLead')}{' '}
                <Link href={SHELL_ROUTES.myExams} className="font-medium text-link hover:underline">
                  {t('examHintLink')}
                </Link>
              </Hint>
            </div>
          </div>

          <AboutField value={draft.about} onChange={(about) => set('about', about)} />

          <div className="flex flex-col gap-2">
            <span id={sessionLabelId} className="text-body-md font-medium text-fg">
              {t('sessionLength')}
            </span>
            <SegmentedControl
              labelledBy={sessionLabelId}
              options={sessionOptions}
              value={draft.isCustomLength ? CUSTOM : String(draft.sessionLength)}
              onChange={(value) => {
                if (value === CUSTOM) {
                  setIsCustomOpen(true);
                  return;
                }
                setDraft((current) => ({
                  ...current,
                  sessionLength: Number(value),
                  isCustomLength: false,
                }));
              }}
            />
            {draft.isCustomLength ? (
              <p className="flex animate-fade-in items-center gap-2 text-caption text-fg-secondary">
                {t('customSet', { minutes: draft.sessionLength })}
                <TextButton
                  className="text-caption"
                  aria-label={t('customChangeLabel', { minutes: draft.sessionLength })}
                  onClick={() => setIsCustomOpen(true)}
                >
                  {t('customChange')}
                </TextButton>
              </p>
            ) : (
              <Hint>{t('sessionHint')}</Hint>
            )}
          </div>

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
            <div className="flex flex-col gap-2 @md:flex-1">
              <span id={partnerLabelId} className="text-body-md font-medium text-fg">
                {t('partnerLevel')}
              </span>
              <SegmentedControl
                labelledBy={partnerLabelId}
                options={PARTNER_LEVELS.map((level) => ({
                  value: level,
                  label: t(`partnerLevels.${level}`),
                }))}
                value={draft.partnerLevel}
                onChange={(level: PartnerLevel) => set('partnerLevel', level)}
                className="[&_label]:text-caption"
              />
            </div>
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

function CompletionCard({ percent, onAddPhoto }: { percent: number; onAddPhoto: () => void }) {
  const t = useTranslations('Settings.Profile');
  return (
    <SettingsCard tone="brand" className="animate-enter">
      <div className="flex flex-col gap-3 @md:flex-row @md:items-center">
        <div
          role="img"
          aria-label={t('completion', { percent })}
          className="grid size-12 shrink-0 place-items-center rounded-full text-body-sm font-semibold text-link"
          style={{
            background: `conic-gradient(var(--color-brand-primary) ${percent * 3.6}deg, var(--color-line) 0deg)`,
          }}
        >
          <span className="grid size-10 place-items-center rounded-full bg-brand-soft" aria-hidden>
            {t('completion', { percent })}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body-md font-semibold text-fg">{t('completionTitle', { percent })}</p>
          <p className="text-body-sm text-fg-secondary">{t('completionBody')}</p>
        </div>
        <Button size="md" onClick={onAddPhoto} className="gap-1.5 self-start @md:self-center">
          <ShellIcon name="plus" size={16} />
          {t('addPhoto')}
        </Button>
      </div>
    </SettingsCard>
  );
}

function AboutField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations('Settings.Profile');
  const id = useId();
  const countId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-body-md font-medium text-fg">
        {t('about')}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={ABOUT_MAX}
        placeholder={t('aboutPlaceholder')}
        value={value}
        aria-describedby={countId}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'min-h-[88px] w-full resize-y rounded-md border border-line-strong bg-surface px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
        )}
      />
      <p id={countId} className="self-end text-caption text-fg-tertiary tabular-nums">
        {t('aboutCount', { count: value.length, max: ABOUT_MAX })}
      </p>
    </div>
  );
}
