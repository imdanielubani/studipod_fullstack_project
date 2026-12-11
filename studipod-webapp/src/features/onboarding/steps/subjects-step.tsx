'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { ChipInput } from '../components/subjects/chip-input';
import { usePrimaryExamName } from '../components/subjects/use-primary-exam-name';
import { useExitDraft } from '../hooks/use-exit-draft';
import { useSaveStep } from '../hooks/use-onboarding';

/**
 * 05 Subjects & weak areas: two free-text tag lists. Subjects are blue chips, weak areas
 * rose. Both may be empty; the step can be skipped. The helper under weak areas is hidden
 * while saving and after a failed save, as in the design.
 */
export function SubjectsStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Subjects');
  const tCommon = useTranslations('Onboarding.Common');
  const saved = progress.answers.subjects;
  const [subjects, setSubjects] = useState<readonly string[]>(saved?.subjects ?? []);
  const [weakAreas, setWeakAreas] = useState<readonly string[]>(saved?.weakAreas ?? []);
  const { save, skip, goBack, isSaving, hasError } = useSaveStep('subjects');
  const examName = usePrimaryExamName(progress);

  const subtitle = examName ? t('subtitle', { exam: examName }) : t('subtitleNoExam');
  const removeLabel = (name: string) => t('remove', { name });

  useExitDraft('subjects', () =>
    subjects.length > 0 || weakAreas.length > 0 ? { subjects, weakAreas } : null,
  );

  return (
    <StepFrame
      title={t('title')}
      subtitle={subtitle}
      primaryLabel={tCommon('continue')}
      onPrimary={() => save({ subjects, weakAreas })}
      isSaving={isSaving}
      hasSaveError={hasError}
      onBack={goBack}
      onSkip={skip}
    >
      <ChipInput
        tone="brand"
        label={t('subjectsLabel')}
        counter={t('counter', { count: subjects.length })}
        placeholder={t('subjectsPlaceholder')}
        addText={t('add')}
        addLabel={t('addSubject')}
        removeLabel={removeLabel}
        values={subjects}
        onChange={setSubjects}
        disabled={isSaving}
      />
      <ChipInput
        tone="accent"
        label={t('weakAreasLabel')}
        counter={t('counter', { count: weakAreas.length })}
        placeholder={t('weakAreasPlaceholder')}
        addText={t('add')}
        addLabel={t('addWeakArea')}
        removeLabel={removeLabel}
        values={weakAreas}
        onChange={setWeakAreas}
        disabled={isSaving}
        description={isSaving || hasError ? undefined : t('helper')}
      />
    </StepFrame>
  );
}
