'use client';

import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';

import { SelectField, type SelectOption } from '@/components/ui/select-field';

export type ExamDraft = {
  /** Stable React key for this exam block. */
  key: string;
  examId: string | null;
  month: string | null;
};

type ExamFieldsProps = {
  /** The first exam is required (unless one has been requested): shows \"Required\". */
  isRequired?: boolean;
  draft: ExamDraft;
  examOptions: readonly SelectOption[];
  monthOptions: readonly SelectOption[];
  onChange: (draft: ExamDraft) => void;
  error?: string;
  examRef: RefObject<HTMLButtonElement | HTMLInputElement | null>;
};

/**
 * One exam and its optional month, both plain dropdowns. An exam that isn't listed is
 * requested from "Can't find your exam? Request it" under the fields.
 */
export function ExamFields({
  draft,
  examOptions,
  monthOptions,
  onChange,
  error,
  examRef,
  isRequired = false,
}: ExamFieldsProps) {
  const t = useTranslations('Onboarding.Exam');
  const common = useTranslations('Onboarding.Common');

  return (
    <div className="flex flex-col gap-6">
      <SelectField
        id={`${draft.key}-exam`}
        label={t('examLabel')}
        hint={isRequired ? common('required') : undefined}
        placeholder={t('examPlaceholder')}
        sheetTitle={t('examSheetTitle')}
        closeLabel={common('close')}
        options={examOptions}
        value={draft.examId}
        onChange={(examId) => onChange({ ...draft, examId })}
        error={error}
        triggerRef={examRef}
      />
      <SelectField
        id={`${draft.key}-month`}
        label={t('monthLabel')}
        hint={common('optional')}
        placeholder={t('monthPlaceholder')}
        sheetTitle={t('monthSheetTitle')}
        closeLabel={common('close')}
        options={monthOptions}
        value={draft.month}
        onChange={(month) => onChange({ ...draft, month })}
      />
    </div>
  );
}
