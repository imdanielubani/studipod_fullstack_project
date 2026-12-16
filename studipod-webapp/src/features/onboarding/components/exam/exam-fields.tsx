'use client';

import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';

import { LongSelectField } from '@/components/ui/long-select-field';
import { SelectField, type SelectOption } from '@/components/ui/select-field';
import { TextAction } from '@/features/authentication/components/auth-parts';

export type ExamDraft = {
  /** Stable React key for this exam block. */
  key: string;
  examId: string | null;
  month: string | null;
};

type ExamFieldsProps = {
  /** The exam is required (unless one has been requested): shows "Required". */
  isRequired?: boolean;
  draft: ExamDraft;
  examOptions: readonly SelectOption[];
  monthOptions: readonly SelectOption[];
  onChange: (draft: ExamDraft) => void;
  error?: string;
  examRef: RefObject<HTMLButtonElement | HTMLInputElement | null>;
  /** A search that finds nothing offers to request the exam, named as typed. */
  onRequest: (name: string) => void;
};

/**
 * One exam and its optional month. The exam list has a search row (there may be many
 * exams); a search with no result offers "Request it". The month is a plain dropdown. An
 * exam that isn't listed is also requested from "Can't find your exam? Request it" under
 * the fields.
 */
export function ExamFields({
  draft,
  examOptions,
  monthOptions,
  onChange,
  error,
  examRef,
  onRequest,
  isRequired = false,
}: ExamFieldsProps) {
  const t = useTranslations('Onboarding.Exam');
  const common = useTranslations('Onboarding.Common');

  return (
    <div className="flex flex-col gap-6">
      <LongSelectField
        id={`${draft.key}-exam`}
        label={t('examLabel')}
        hint={isRequired ? common('required') : undefined}
        placeholder={t('examPlaceholder')}
        sheetTitle={t('examSheetTitle')}
        closeLabel={common('close')}
        searchFrom={0}
        searchPlaceholder={t('examSearch')}
        moreLabel={(count) => t('examMore', { count })}
        renderNoResults={(query, close) => (
          <div className="flex animate-fade-in flex-col items-start gap-1 px-3 py-4">
            <p className="text-body-sm text-fg-secondary">
              {t('examNoResults', { query: query.trim() })}
            </p>
            <TextAction
              onClick={() => {
                close();
                onRequest(query);
              }}
              className="text-body-sm"
            >
              {t('requestIt')}
            </TextAction>
          </div>
        )}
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
