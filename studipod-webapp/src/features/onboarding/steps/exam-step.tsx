'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import type { SelectOption } from '@/components/ui/select-field';
import { TextAction } from '@/features/authentication/components/auth-parts';
import { RequestExamDialog } from '@/features/examinations/components/request-exam-dialog';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { loadOnboardingApi, type ExamChoice } from '../api';
import { ExamFields, type ExamDraft } from '../components/exam/exam-fields';
import { countryLabel, countryName, monthOptions, withMonth } from '../components/exam/exam-format';
import { ExamLoading } from '../components/exam/exam-loading';
import { PRESELECTED_COUNTRY } from '../components/location/location-data';
import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { useExitDraft } from '../hooks/use-exit-draft';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

const DRAFT_KEY = 'exam-main';

/** The main exam: the first saved one (an account may have more from My exams). */
function initialDraft(saved: readonly ExamChoice[] | undefined): ExamDraft {
  const main = saved?.[0];
  return { key: DRAFT_KEY, examId: main?.examId || null, month: main?.month ?? null };
}

/**
 * Step 4 · Your exam (design 11 · Onboarding). Onboarding takes one exam, the main one: the
 * exams come from the countries chosen in Step 2, searched in the list, with an optional
 * month. More exams are added later in My exams (up to 1000). An account that already has
 * more keeps them: the step shows and saves only the main one and says where the others
 * are. "Request it" and an empty search open the Request an exam popup.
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
  // Exams after the main one (added in My exams): kept by the backend, never sent from here.
  const otherExams = Math.max(0, (progress.answers.exam?.exams.length ?? 0) - 1);

  const [draft, setDraft] = useState<ExamDraft>(() => initialDraft(progress.answers.exam?.exams));
  const [isExamMissing, setIsExamMissing] = useState(false);
  const [request, setRequest] = useState({ isOpen: false, name: '' });
  // Exams requested because they aren't listed: with one requested, choosing is optional.
  const [requested, setRequested] = useState<readonly string[]>(
    () => progress.answers.exam?.requestedExams ?? [],
  );
  const examRef = useRef<HTMLButtonElement | HTMLInputElement | null>(null);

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
    if (draft.examId && !exams.data.some((exam) => exam.id === draft.examId)) {
      setDraft({ ...draft, examId: null });
    }
  }

  const showCountry = countries.length > 1;
  const examOptions: SelectOption[] = (exams.data ?? []).map((exam) => ({
    value: exam.id,
    label: exam.name,
    meta: showCountry ? countryName(exam.country, locale) : undefined,
  }));
  const months = monthOptions(new Date(), locale);

  const updateDraft = (next: ExamDraft) => {
    setDraft(next);
    if (next.examId) setIsExamMissing(false);
  };

  const chosen = (): ExamChoice[] =>
    draft.examId ? [{ examId: draft.examId, month: draft.month }] : [];

  useExitDraft('exam', () => {
    if (!draft.examId && requested.length === 0) return null;
    return { exams: chosen(), ...(requested.length > 0 ? { requestedExams: requested } : {}) };
  });

  const onContinue = () => {
    if (exams.isPending) return;
    const requestedExams = requested.length > 0 ? { requestedExams: requested } : {};
    // An exam must be chosen, unless the candidate has requested theirs because it isn't listed.
    if (!draft.examId && requested.length === 0) {
      setIsExamMissing(true);
      focusWithoutKeyboard(examRef.current);
      return;
    }
    setIsExamMissing(false);
    save({ exams: chosen(), ...requestedExams });
  };

  const listFormat = new Intl.ListFormat(locale, { type: 'conjunction' });

  const addRequested = (examName: string) => {
    setRequested((list) =>
      list.some((name) => name.toLocaleLowerCase() === examName.toLocaleLowerCase())
        ? list
        : [...list, examName],
    );
    setIsExamMissing(false);
  };

  const openRequest = (name = '') => setRequest({ isOpen: true, name: name.trim() });

  const subtitle = home ? t('subtitle', home) : t('subtitleNoCountry');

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
        <ExamFields
          draft={draft}
          examOptions={examOptions}
          onRequest={openRequest}
          monthOptions={withMonth(months, draft.month, locale)}
          onChange={updateDraft}
          error={isExamMissing ? t('examRequired') : undefined}
          examRef={examRef}
          isRequired={requested.length === 0}
        />
        <p className="inline-flex flex-wrap items-center gap-1 text-body-md text-fg-secondary">
          {t('cantFind')}
          <TextAction onClick={() => openRequest()} className="text-body-md">
            {t('requestIt')}
          </TextAction>
        </p>
        {otherExams > 0 ? (
          <p className="animate-fade-in text-caption text-fg-tertiary">
            {t('otherExams', { count: otherExams })}
          </p>
        ) : null}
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
