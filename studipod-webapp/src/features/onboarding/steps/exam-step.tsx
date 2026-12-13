'use client';

import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import type { SelectOption } from '@/components/ui/select-field';
import { TextAction } from '@/features/authentication/components/auth-parts';
import { RequestExamDialog } from '@/features/examinations/components/request-exam-dialog';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { loadOnboardingApi, type ExamChoice } from '../api';
import { ExamFields, type ExamDraft } from '../components/exam/exam-fields';
import {
  countryLabel,
  countryName,
  formatMonth,
  monthOptions,
  withMonth,
} from '../components/exam/exam-format';
import { ExamLoading } from '../components/exam/exam-loading';
import { ExamSummaryCard } from '../components/exam/exam-summary-card';
import { PRESELECTED_COUNTRY } from '../components/location/location-data';
import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { useExitDraft } from '../hooks/use-exit-draft';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

/** Onboarding takes a primary exam and at most one more. */
const MAX_EXAMS = 2;

function initialDrafts(saved: readonly ExamChoice[] | undefined): ExamDraft[] {
  const exams = saved?.length ? saved.slice(0, MAX_EXAMS) : [{ examId: '', month: null }];
  return exams.map((exam, index) => ({
    key: `exam-${index}`,
    examId: exam.examId || null,
    month: exam.month,
  }));
}

/**
 * Step 4 · Your exam (design 11 · Onboarding). The exams come from the countries chosen in
 * Step 2. The candidate picks an exam (required) and an optional month; "Add another exam"
 * collapses the first into the Primary card and opens a second block (two at most).
 * "Request it" and an empty search open the Request an exam popup.
 */
export function ExamStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Exam');
  const common = useTranslations('Onboarding.Common');
  const requestCopy = useTranslations('Onboarding.Exam.Request');
  const locale = useLocale();
  const { save, goBack, isSaving, hasError } = useSaveStep('exam');

  const location = progress.answers.location;
  const homeCountry = location?.homeCountry ?? null;
  const countries = location?.countries.length
    ? location.countries
    : homeCountry
      ? [homeCountry]
      : [];
  const home = homeCountry ? countryLabel(homeCountry, locale) : null;

  const [drafts, setDrafts] = useState<ExamDraft[]>(() =>
    initialDrafts(progress.answers.exam?.exams),
  );
  // The exam shown as fields; any other is collapsed into a card. The second when there are two.
  const [editing, setEditing] = useState(() => drafts.length - 1);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // Blocks animate in only after the candidate changes them (the step has its own entrance).
  const [hasChanged, setHasChanged] = useState(false);
  const [request, setRequest] = useState({ isOpen: false, name: '' });
  // Exams requested because they aren't listed: with one requested, choosing is optional.
  const [requested, setRequested] = useState<readonly string[]>(
    () => progress.answers.exam?.requestedExams ?? [],
  );
  const examRef = useRef<HTMLButtonElement | HTMLInputElement | null>(null);
  const nextKey = useRef(drafts.length);

  const exams = useQuery({
    queryKey: onboardingKeys.catalogue('exams', countries),
    queryFn: async () => (await loadOnboardingApi()).listExams(countries),
    staleTime: Number.POSITIVE_INFINITY,
  });

  // A saved exam that is not offered for the current countries (the candidate changed
  // Where you are) is cleared once the list loads, so it can't be saved again.
  const [checkedCatalogue, setCheckedCatalogue] = useState<unknown>(null);
  if (exams.data && checkedCatalogue !== exams.data) {
    setCheckedCatalogue(exams.data);
    const offered = new Set(exams.data.map((exam) => exam.id));
    if (drafts.some((draft) => draft.examId && !offered.has(draft.examId))) {
      setDrafts(
        drafts.map((draft) =>
          draft.examId && !offered.has(draft.examId) ? { ...draft, examId: null } : draft,
        ),
      );
    }
  }

  const showCountry = countries.length > 1;
  const examOptions: SelectOption[] = (exams.data ?? []).map((exam) => ({
    value: exam.id,
    label: exam.name,
    meta: showCountry ? countryName(exam.country, locale) : undefined,
  }));
  const examName = (id: string | null) =>
    examOptions.find((option) => option.value === id)?.label ?? '';
  const months = monthOptions(new Date(), locale);
  const current = drafts[editing];

  /** The exam being edited needs a choice before it can collapse or be saved. */
  const requireExam = (): boolean => {
    if (current?.examId) return true;
    setErrorKey(current?.key ?? null);
    focusWithoutKeyboard(examRef.current);
    return false;
  };

  const updateDraft = (next: ExamDraft) => {
    setDrafts((list) => list.map((draft) => (draft.key === next.key ? next : draft)));
    if (next.examId && errorKey === next.key) setErrorKey(null);
  };

  const addExam = () => {
    if (!requireExam()) return;
    const key = `exam-${nextKey.current++}`;
    setDrafts((list) => [...list, { key, examId: null, month: null }]);
    setEditing(drafts.length);
    setHasChanged(true);
  };

  const editExam = (index: number) => {
    if (!requireExam()) return;
    setEditing(index);
    setHasChanged(true);
  };

  // Removing the primary promotes the second exam.
  const removeExam = (index: number) => {
    setDrafts((list) => list.filter((_, position) => position !== index));
    setEditing(0);
    setErrorKey(null);
    setHasChanged(true);
  };

  useExitDraft('exam', () => {
    const chosen = drafts.flatMap(({ examId, month }) => (examId ? [{ examId, month }] : []));
    if (chosen.length === 0 && requested.length === 0) return null;
    return { exams: chosen, ...(requested.length > 0 ? { requestedExams: requested } : {}) };
  });

  const onContinue = () => {
    if (exams.isPending) return;
    const chosen = drafts.flatMap(({ examId, month }) => (examId ? [{ examId, month }] : []));
    const requestedExams = requested.length > 0 ? { requestedExams: requested } : {};
    // An exam must be chosen, unless the candidate has requested theirs because it isn't listed.
    if (chosen.length === 0 && requested.length > 0) {
      setErrorKey(null);
      save({ exams: [], ...requestedExams });
      return;
    }
    if (!requireExam()) return;
    save({ exams: chosen, ...requestedExams });
  };

  const listFormat = new Intl.ListFormat(locale, { type: 'conjunction' });

  const addRequested = (examName: string) => {
    setRequested((list) =>
      list.some((name) => name.toLocaleLowerCase() === examName.toLocaleLowerCase())
        ? list
        : [...list, examName],
    );
    setErrorKey(null);
  };

  const openRequest = () => setRequest({ isOpen: true, name: '' });

  const subtitle = home ? t('subtitle', home) : t('subtitleNoCountry');

  const renderFields = (draft: ExamDraft) => (
    <ExamFields
      draft={draft}
      examOptions={examOptions}
      monthOptions={withMonth(months, draft.month, locale)}
      onChange={updateDraft}
      error={errorKey === draft.key ? t('examRequired') : undefined}
      examRef={examRef}
      isRequired={draft.key === drafts[0]?.key && requested.length === 0}
    />
  );

  const renderExam = (draft: ExamDraft, index: number) => {
    // Keyed by position too, so a promoted exam re-enters instead of jumping up.
    const key = `${draft.key}-${index}-${index === editing ? 'fields' : 'card'}`;
    if (index !== editing) {
      return (
        <ExamSummaryCard
          key={key}
          examName={examName(draft.examId)}
          monthShort={draft.month ? formatMonth(draft.month, locale, 'short') : null}
          monthLong={draft.month ? formatMonth(draft.month, locale, 'long') : null}
          isPrimary={index === 0}
          onEdit={() => editExam(index)}
          onRemove={() => removeExam(index)}
        />
      );
    }
    if (index === 0) {
      return (
        <div key={key} className={cn(hasChanged && 'animate-enter')}>
          {renderFields(draft)}
        </div>
      );
    }
    return (
      <section
        key={key}
        aria-labelledby={`${draft.key}-heading`}
        className="flex animate-enter flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={`${draft.key}-heading`} className="text-h4 font-semibold text-fg">
            {t('secondExam')}
          </h2>
          <button
            type="button"
            onClick={() => removeExam(index)}
            aria-label={t('removeSecond')}
            className="cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('remove')}
          </button>
        </div>
        {renderFields(draft)}
      </section>
    );
  };

  const renderBody = () => {
    if (exams.isPending) {
      return <ExamLoading message={home ? t('loading', home) : t('loadingNoCountry')} />;
    }
    if (exams.isError) {
      return (
        <Alert
          tone="danger"
          title={t('loadErrorTitle')}
          actions={
            <TextAction onClick={() => void exams.refetch()} className="text-body-sm">
              {t('retry')}
            </TextAction>
          }
        >
          {t('loadErrorBody')}
        </Alert>
      );
    }
    return (
      <div className="flex animate-fade-in flex-col gap-6">
        {drafts.map(renderExam)}
        {drafts.length < MAX_EXAMS ? (
          <div
            className={cn(
              'flex flex-col items-start gap-3 md:flex-row md:gap-8',
              hasChanged && 'animate-fade-in',
            )}
          >
            <button
              type="button"
              onClick={addExam}
              className="inline-flex cursor-pointer items-center gap-1 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              <Image
                src="/icons/onboarding/plus-16-brand.svg"
                alt=""
                width={16}
                height={16}
                unoptimized
                className="size-4 shrink-0"
              />
              {t('addAnother')}
            </button>
            <p className="inline-flex flex-wrap items-center gap-1 text-body-md text-fg-secondary">
              {t('cantFind')}
              <TextAction onClick={openRequest} className="text-body-md">
                {t('requestIt')}
              </TextAction>
            </p>
          </div>
        ) : (
          <p className="animate-fade-in text-caption text-fg-tertiary">{t('multiFootnote')}</p>
        )}
        {requested.length > 0 ? (
          <Alert tone="info" title={t('requestedTitle', { count: requested.length })}>
            {t('requestedBody', {
              count: requested.length,
              names: listFormat.format(requested),
            })}
          </Alert>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <StepFrame
        title={t('title')}
        subtitle={subtitle}
        primaryLabel={common('continue')}
        onPrimary={onContinue}
        primaryDisabled={exams.isPending}
        isSaving={isSaving}
        hasSaveError={hasError}
        onBack={goBack}
      >
        {renderBody()}
      </StepFrame>
      <RequestExamDialog
        open={request.isOpen}
        onClose={() => setRequest((state) => ({ ...state, isOpen: false }))}
        initialName={request.name}
        country={homeCountry ?? countries[0] ?? PRESELECTED_COUNTRY}
        onSend={async ({ country, name, details }) =>
          (await loadOnboardingApi()).requestExam({ country, name, details })
        }
        onSent={({ name }) => addRequested(name)}
        copy={{
          body: requestCopy('body'),
          footnote: requestCopy('footnote'),
          sentTitle: requestCopy('sentTitle'),
          sentBody: (exam) => requestCopy('sentBody', { exam }),
        }}
      />
    </>
  );
}
