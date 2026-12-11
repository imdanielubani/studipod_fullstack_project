'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { RadioCard } from '@/components/ui/radio-card';
import { SegmentedControl } from '@/components/ui/segmented-control';

import {
  loadOnboardingApi,
  PARTNER_LEVELS,
  SESSION_LENGTHS,
  type PartnerLevel,
  type SessionLength,
} from '../api';
import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { CustomLengthDialog } from '../components/study-style/custom-length-dialog';
import { LanguageFields, type LanguageRow } from '../components/study-style/language-fields';
import { useExitDraft } from '../hooks/use-exit-draft';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

const LANGUAGE_LABELS = ['first', 'second', 'third'] as const;
const PARTNER_TITLES = { similar: 'partnerSimilar', any: 'partnerAny' } as const;
const CUSTOM = 'custom';

function isPreset(minutes: number): boolean {
  return (SESSION_LENGTHS as readonly number[]).includes(minutes);
}

function initialRows(saved: readonly string[] | undefined): readonly LanguageRow[] {
  // Nothing is chosen for the candidate: an empty first row shows "Choose a language".
  const codes = saved && saved.length > 0 ? saved : [''];
  return codes.map((code, index) => ({ id: index + 1, code }));
}

function labelKey(index: number): (typeof LANGUAGE_LABELS)[number] {
  return LANGUAGE_LABELS[index] ?? 'third';
}

/**
 * Study style: study languages, usual session length and partner level. Nothing is chosen
 * in advance, so the profile only holds answers the candidate gave: Continue asks for any
 * that are missing, and Skip leaves the step for later. Partner cards sit in a row on
 * tablet and desktop and stack on phones.
 *
 * Session length: 30, 45, 60, 90 or Custom. Custom opens a centred popup for
 * 5 to 180 minutes; once set, "Custom: 75 minutes · Change" shows under the control.
 * Cancelling a first custom length goes back to the previous choice.
 */
export function StudyStyleStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.StudyStyle');
  const tCommon = useTranslations('Onboarding.Common');
  const saved = progress.answers['study-style'];
  const [rows, setRows] = useState(() => initialRows(saved?.languages));
  const [sessionMinutes, setSessionMinutes] = useState<SessionLength | null>(
    saved?.sessionMinutes ?? null,
  );
  const [partnerLevel, setPartnerLevel] = useState<PartnerLevel | null>(
    saved?.partnerLevel ?? null,
  );
  const [showErrors, setShowErrors] = useState(false);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const { save, skip, goBack, isSaving, hasError } = useSaveStep('study-style');
  const sessionLabelId = useId();
  const partnerLabelId = useId();
  const partnerName = useId();

  const { data: languages, isPending } = useQuery({
    queryKey: onboardingKeys.catalogue('languages'),
    queryFn: async () => (await loadOnboardingApi()).listLanguages(),
    staleTime: Number.POSITIVE_INFINITY,
  });

  const sessionOptions = [
    ...SESSION_LENGTHS.map((minutes) => ({
      value: String(minutes),
      label: t('sessionOption', { minutes }),
    })),
    { value: CUSTOM, label: t('sessionCustom') },
  ];
  const isCustom = sessionMinutes !== null && !isPreset(sessionMinutes);
  // Custom stays lit while its popup is open, as in the design.
  const sessionValue =
    isCustomOpen || isCustom ? CUSTOM : sessionMinutes === null ? '' : String(sessionMinutes);
  const chosenLanguages = rows.map((row) => row.code).filter(Boolean);
  const isMissingLanguage = chosenLanguages.length === 0;

  useExitDraft('study-style', () =>
    chosenLanguages.length > 0 && sessionMinutes !== null && partnerLevel !== null
      ? { languages: chosenLanguages, sessionMinutes, partnerLevel }
      : null,
  );

  const submit = () => {
    if (isMissingLanguage || sessionMinutes === null || partnerLevel === null) {
      setShowErrors(true);
      return;
    }
    save({ languages: chosenLanguages, sessionMinutes, partnerLevel });
  };

  const chooseSession = (value: string) => {
    if (value === CUSTOM) setIsCustomOpen(true);
    else setSessionMinutes(Number(value));
  };

  return (
    <StepFrame
      title={t('title')}
      subtitle={t('subtitle')}
      primaryLabel={tCommon('continue')}
      onPrimary={submit}
      isSaving={isSaving}
      hasSaveError={hasError}
      onBack={goBack}
      onSkip={skip}
    >
      <LanguageFields
        rows={rows}
        onChange={setRows}
        languages={languages ?? []}
        isLoading={isPending}
        disabled={isSaving}
        labelFor={(index) => t(`languageLabels.${labelKey(index)}`)}
        removeText={t('removeLanguage')}
        removeLabelFor={(index) => t(`removeLanguageLabels.${labelKey(index)}`)}
        addText={t('addLanguage')}
        placeholder={isPending ? t('languagesLoading') : t('languagePlaceholder')}
        closeLabel={tCommon('close')}
        firstError={showErrors && isMissingLanguage ? t('languageRequired') : undefined}
      />

      <div className="flex flex-col gap-2">
        <span id={sessionLabelId} className="text-body-md font-medium text-fg">
          {t('sessionLabel')}
        </span>
        <SegmentedControl
          labelledBy={sessionLabelId}
          options={sessionOptions}
          value={sessionValue}
          onChange={chooseSession}
          disabled={isSaving}
        />
        {isCustom ? (
          <p className="flex animate-fade-in items-center gap-2 text-body-sm text-fg-secondary">
            <span>{t('customSet', { minutes: sessionMinutes })}</span>
            <button
              type="button"
              onClick={() => setIsCustomOpen(true)}
              disabled={isSaving}
              aria-label={t('customChangeLabel', { minutes: sessionMinutes })}
              className="cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('customChange')}
            </button>
          </p>
        ) : null}
        {showErrors && sessionMinutes === null ? (
          <FieldMessage>{t('sessionRequired')}</FieldMessage>
        ) : null}
        <CustomLengthDialog
          open={isCustomOpen}
          initialMinutes={isCustom ? sessionMinutes : null}
          onCancel={() => setIsCustomOpen(false)}
          onSave={(minutes) => {
            setSessionMinutes(minutes);
            setIsCustomOpen(false);
          }}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span id={partnerLabelId} className="text-body-md font-medium text-fg">
          {t('partnerLabel')}
        </span>
        <div
          role="radiogroup"
          aria-labelledby={partnerLabelId}
          className="flex flex-col gap-3 md:flex-row"
        >
          {PARTNER_LEVELS.map((level) => (
            <RadioCard
              key={level}
              name={partnerName}
              value={level}
              checked={partnerLevel === level}
              onChange={() => setPartnerLevel(level)}
              title={t(PARTNER_TITLES[level])}
              disabled={isSaving}
              className="md:flex-1"
            />
          ))}
        </div>
        {showErrors && partnerLevel === null ? (
          <FieldMessage>{t('partnerRequired')}</FieldMessage>
        ) : null}
      </div>
    </StepFrame>
  );
}
