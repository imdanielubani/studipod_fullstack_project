'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { RadioCard } from '@/components/ui/radio-card';
import { Switch } from '@/components/ui/switch';

import { VISIBILITY_OPTIONS, type Visibility } from '../api';
import { usePrimaryExamName } from '../components/exam-days/use-exam-days-format';
import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { VisibilityPreview } from '../components/visibility/visibility-preview';
import { useExitDraft } from '../hooks/use-exit-draft';
import { useSaveStep } from '../hooks/use-onboarding';

/**
 * 08 Visibility: who can find the candidate and which details their profile shows, with a
 * live "How others see you" card. "Finish setup" saves and moves on to Finding partners.
 */
export function VisibilityStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Visibility');
  const { save, goBack, isSaving, hasError } = useSaveStep('visibility');
  const saved = progress.answers.visibility;

  const [visibility, setVisibility] = useState<Visibility>(saved?.visibility ?? 'same-exam');
  const [showProfession, setShowProfession] = useState(saved?.showProfession ?? true);
  const [showEducationLevel, setShowEducationLevel] = useState(saved?.showEducationLevel ?? true);
  const [showExamDate, setShowExamDate] = useState(saved?.showExamDate ?? true);

  const examName = usePrimaryExamName(progress) ?? t('examFallback');

  useExitDraft('visibility', () => ({
    visibility,
    showProfession,
    showEducationLevel,
    showExamDate,
  }));

  return (
    <StepFrame
      title={t('title')}
      subtitle={t('subtitle')}
      primaryLabel={t('finish')}
      onPrimary={() => save({ visibility, showProfession, showEducationLevel, showExamDate })}
      isSaving={isSaving}
      hasSaveError={hasError}
      onBack={goBack}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div role="radiogroup" aria-label={t('optionsLabel')} className="flex flex-col gap-3">
            {VISIBILITY_OPTIONS.map((option) => (
              <RadioCard
                key={option}
                name="visibility"
                value={option}
                checked={visibility === option}
                onChange={(value) => setVisibility(value as Visibility)}
                title={t(`options.${option}.title`)}
                badge={
                  option === 'same-exam' ? (
                    <span className="rounded-full bg-success-bg px-2 py-0.5 text-caption font-medium text-success-fg">
                      {t('recommended')}
                    </span>
                  ) : undefined
                }
                description={t(`options.${option}.description`, { exam: examName })}
              />
            ))}
          </div>
          {/* Its own titled group under a rule, so the switches don't read as more options. */}
          <fieldset className="flex flex-col gap-4 border-t border-line pt-5">
            <legend className="float-left mb-1 w-full text-body-md font-medium text-fg">
              {t('detailsLabel')}
            </legend>
            <Switch
              label={t('showProfession')}
              checked={showProfession}
              onChange={setShowProfession}
            />
            <Switch
              label={t('showEducationLevel')}
              checked={showEducationLevel}
              onChange={setShowEducationLevel}
            />
            <Switch label={t('showExamDate')} checked={showExamDate} onChange={setShowExamDate} />
          </fieldset>
        </div>
        <VisibilityPreview
          progress={progress}
          showProfession={showProfession}
          showEducationLevel={showEducationLevel}
          showExamDate={showExamDate}
        />
      </div>
    </StepFrame>
  );
}
