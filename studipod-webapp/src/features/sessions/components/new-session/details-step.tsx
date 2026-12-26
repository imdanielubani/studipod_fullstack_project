'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { LongSelectField } from '@/components/ui/long-select-field';
import { RadioCard } from '@/components/ui/radio-card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { useMyExams } from '@/features/examinations/hooks/use-exams';
import { formatMonth } from '@/features/onboarding/components/exam/exam-format';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import type { Visibility } from '../../lib/session-model';
import { useBookingRules, useSessionsStore } from '../../lib/sessions-store';
import { CustomLengthDialog } from './custom-length-dialog';
import {
  isPresetLength,
  VISIBILITIES,
  type NewSessionDraft,
  type SessionType,
} from './new-session-data';

const CUSTOM = 'custom';

/**
 * The chosen exam's subjects and study group ("Final FRCA, Sep 2027"), as saved in My exams.
 * An exam with no saved subjects offers its own name as the subject.
 */
export function useExamChoices(exam: string): { subjects: readonly string[]; group: string } {
  const locale = useLocale();
  const myExam = useMyExams().data?.find((entry) => entry.name === exam);
  const subjects = myExam?.subjects.length ? myExam.subjects : exam ? [exam] : [];
  const group = myExam?.examMonth
    ? `${exam}, ${formatMonth(myExam.examMonth, locale, 'short')}`
    : exam;
  return { subjects, group };
}
const SESSION_TYPES: readonly SessionType[] = ['scheduled', 'now'];
const LABEL = 'text-body-md font-medium text-fg';

type DetailsStepProps = {
  draft: NewSessionDraft;
  onChange: (patch: Partial<NewSessionDraft>) => void;
  showErrors: boolean;
};

/**
 * Step 1, Details: session type, exam, subject, length (30, 45, 60, 90 or Custom) and who
 * can see it. Tablet and desktop use radio cards for the type and visibility; phones use
 * segmented controls, with the chosen visibility's description underneath.
 */
export function DetailsStep({ draft, onChange, showErrors }: DetailsStepProps) {
  const t = useTranslations('Sessions.newSession.details');
  const ids = useId();
  const isWide = useMediaQuery(TABLET_UP);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const rules = useBookingRules();
  const exams = useSessionsStore((state) => state.exams);
  const examOptions = exams ? exams.map((exam) => exam.name) : [];
  const { subjects, group } = useExamChoices(draft.exam);
  // Visibilities the admin dashboard has switched off aren't offered (Private always is).
  const visibilities = VISIBILITIES.filter((value) => rules.visibility[value]);

  const isCustom = !isPresetLength(draft.minutes);
  // Custom stays lit while its popup is open, as in the design.
  const lengthValue = isCustomOpen || isCustom ? CUSTOM : String(draft.minutes);
  const lengthOptions = [
    ...rules.sessionLengths.map((minutes) => ({
      value: String(minutes),
      label: t('lengthOption', { minutes }),
    })),
    ...(rules.customLength.enabled ? [{ value: CUSTOM, label: t('custom') }] : []),
  ];

  const typeTitles: Record<SessionType, { title: string; body: string }> = {
    scheduled: { title: t('scheduled'), body: t('scheduledBody') },
    now: { title: t('now'), body: t('nowBody') },
  };
  const visibilityTitles: Record<Visibility, { title: string; body: string }> = {
    private: { title: t('private'), body: t('privateBody', { max: rules.maxPeople.private }) },
    group: {
      title: t('group'),
      body: t('groupBody', { group, max: rules.maxPeople.group }),
    },
    open: {
      title: t('open'),
      body: t('openBody', { exam: draft.exam, max: rules.maxPeople.open }),
    },
  };

  const subjectError = showErrors && !draft.subject ? t('subjectRequired') : undefined;

  return (
    <div className="flex enter-stagger flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend id={`${ids}-type`} className={cn(LABEL, 'mb-3 max-md:sr-only')}>
          {t('typeLabel')}
        </legend>
        {isWide ? (
          <div className="grid grid-cols-2 gap-3">
            {SESSION_TYPES.map((value) => (
              <RadioCard
                key={value}
                name={`${ids}-type-cards`}
                value={value}
                checked={draft.type === value}
                onChange={() => onChange({ type: value })}
                title={typeTitles[value].title}
                description={typeTitles[value].body}
                radioSide="start"
              />
            ))}
          </div>
        ) : (
          <SegmentedControl
            labelledBy={`${ids}-type`}
            options={SESSION_TYPES.map((value) => ({ value, label: typeTitles[value].title }))}
            value={draft.type}
            onChange={(type) => onChange({ type })}
          />
        )}
      </fieldset>

      <div className="grid gap-6 md:grid-cols-2 md:gap-4">
        {/* Up to 1000 exams: a long list gets a search and is never listed whole. */}
        <LongSelectField
          label={t('exam')}
          placeholder={t('examPlaceholder')}
          sheetTitle={t('exam')}
          closeLabel={t('close')}
          searchPlaceholder={t('examSearch')}
          moreLabel={(count) => t('examMore', { count })}
          options={examOptions.map((exam) => ({ value: exam, label: exam }))}
          value={draft.exam}
          onChange={(exam) => onChange({ exam })}
        />
        <SelectField
          label={t('subject')}
          placeholder={t('subjectPlaceholder')}
          sheetTitle={t('subject')}
          closeLabel={t('close')}
          options={subjects.map((subject) => ({ value: subject, label: subject }))}
          value={draft.subject}
          onChange={(subject) => onChange({ subject })}
          error={subjectError}
        />
      </div>

      <div className="flex flex-col gap-3">
        <span id={`${ids}-length`} className={LABEL}>
          {t('length')}
        </span>
        <SegmentedControl
          labelledBy={`${ids}-length`}
          options={lengthOptions}
          value={lengthValue}
          onChange={(value) => {
            if (value === CUSTOM) setIsCustomOpen(true);
            else onChange({ minutes: Number(value) });
          }}
        />
        {isCustom ? (
          <p className="flex animate-fade-in items-center gap-2 text-body-sm text-fg-secondary">
            <span>{t('customSet', { minutes: draft.minutes })}</span>
            <button
              type="button"
              onClick={() => setIsCustomOpen(true)}
              aria-label={t('customChangeLabel', { minutes: draft.minutes })}
              className="-my-3 cursor-pointer rounded-sm py-3 font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none md:my-0 md:py-0"
            >
              {t('customChange')}
            </button>
          </p>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend id={`${ids}-visibility`} className={cn(LABEL, 'mb-3')}>
          {isWide ? t('visibilityLabel') : t('visibilityShort')}
        </legend>
        {isWide ? (
          <div className="flex flex-col gap-3">
            {visibilities.map((value) => (
              <RadioCard
                key={value}
                name={`${ids}-visibility-cards`}
                value={value}
                checked={draft.visibility === value}
                onChange={() => onChange({ visibility: value })}
                title={visibilityTitles[value].title}
                description={visibilityTitles[value].body}
                radioSide="start"
              />
            ))}
          </div>
        ) : (
          <>
            <SegmentedControl
              labelledBy={`${ids}-visibility`}
              options={visibilities.map((value) => ({
                value,
                label: visibilityTitles[value].title,
              }))}
              value={draft.visibility}
              onChange={(visibility) => onChange({ visibility })}
            />
            <p key={draft.visibility} className="animate-fade-in text-body-sm text-fg-secondary">
              {visibilityTitles[draft.visibility].body}
            </p>
          </>
        )}
      </fieldset>

      <CustomLengthDialog
        open={isCustomOpen}
        initialMinutes={isCustom ? draft.minutes : null}
        onCancel={() => setIsCustomOpen(false)}
        onSave={(minutes) => {
          onChange({ minutes });
          setIsCustomOpen(false);
        }}
      />
    </div>
  );
}
