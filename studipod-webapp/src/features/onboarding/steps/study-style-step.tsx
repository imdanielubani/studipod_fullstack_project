'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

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
import { LanguageFields, type LanguageRow } from '../components/study-style/language-fields';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

const DEFAULT_LANGUAGE = 'en';
const DEFAULT_SESSION: SessionLength = 60;
const DEFAULT_PARTNER_LEVEL: PartnerLevel = 'similar';
const LANGUAGE_LABELS = ['first', 'second', 'third'] as const;
const PARTNER_TITLES = { similar: 'partnerSimilar', any: 'partnerAny' } as const;

function initialRows(saved: readonly string[] | undefined): readonly LanguageRow[] {
  const codes = saved && saved.length > 0 ? saved : [DEFAULT_LANGUAGE];
  return codes.map((code, index) => ({ id: index + 1, code }));
}

function labelKey(index: number): (typeof LANGUAGE_LABELS)[number] {
  return LANGUAGE_LABELS[index] ?? 'third';
}

/**
 * 06 Study style: study languages, usual session length and partner level. Everything has
 * a default (English, 60 min, similar level), so Continue always saves; the step can also
 * be skipped. Partner cards sit in a row on tablet and desktop and stack on phones.
 */
export function StudyStyleStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.StudyStyle');
  const tCommon = useTranslations('Onboarding.Common');
  const saved = progress.answers['study-style'];
  const [rows, setRows] = useState(() => initialRows(saved?.languages));
  const [sessionMinutes, setSessionMinutes] = useState<SessionLength>(
    saved?.sessionMinutes ?? DEFAULT_SESSION,
  );
  const [partnerLevel, setPartnerLevel] = useState<PartnerLevel>(
    saved?.partnerLevel ?? DEFAULT_PARTNER_LEVEL,
  );
  const { save, skip, goBack, isSaving, hasError } = useSaveStep('study-style');
  const sessionLabelId = useId();
  const partnerLabelId = useId();
  const partnerName = useId();

  const { data: languages, isPending } = useQuery({
    queryKey: onboardingKeys.catalogue('languages'),
    queryFn: async () => (await loadOnboardingApi()).listLanguages(),
    staleTime: Number.POSITIVE_INFINITY,
  });

  const sessionOptions = SESSION_LENGTHS.map((minutes) => ({
    value: String(minutes),
    label: t('sessionOption', { minutes }),
  }));

  return (
    <StepFrame
      title={t('title')}
      subtitle={t('subtitle')}
      primaryLabel={tCommon('continue')}
      onPrimary={() =>
        save({ languages: rows.map((row) => row.code), sessionMinutes, partnerLevel })
      }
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
      />

      <div className="flex flex-col gap-2">
        <span id={sessionLabelId} className="text-body-md font-medium text-fg">
          {t('sessionLabel')}
        </span>
        <SegmentedControl
          labelledBy={sessionLabelId}
          options={sessionOptions}
          value={String(sessionMinutes)}
          onChange={(value) => setSessionMinutes(Number(value) as SessionLength)}
          disabled={isSaving}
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
      </div>
    </StepFrame>
  );
}
