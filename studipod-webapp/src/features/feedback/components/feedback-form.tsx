'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { IMPROVE_TAGS, POSITIVE_TAGS, type FeedbackState, type FeedbackTag } from '../api/contract';
import { feedbackKeys, useSaveFeedback } from '../hooks/use-feedback';
import {
  feedbackProblemOf,
  fieldsWithErrors,
  isStaleProblem,
  referenceOf,
  type FeedbackField,
  type FeedbackProblem,
} from '../lib/feedback-problems';
import {
  draftOf,
  inputOf,
  issueForApiField,
  issuesOf,
  type DraftIssue,
  type DraftIssues,
  type FeedbackDraft,
  type StudyAgainChoice,
} from './feedback-draft';
import { StarRatingInput } from './rating-stars';
import { ReportProblem } from './report-problem';

type FeedbackFormProps = {
  state: FeedbackState;
  mode: 'give' | 'edit';
  /** Sent: the answer, and whether a report went with it. */
  onSaved: (state: FeedbackState, didReport: boolean) => void;
  /** Edit only: back to the summary without saving. */
  onCancel?: () => void;
};

/** The order the form looks for the first problem to move focus to. */
const FIELD_ORDER: readonly FeedbackField[] = [
  'rating',
  'tags',
  'studyAgain',
  'comment',
  'reportUser',
  'reportReason',
  'reportDetails',
];

function useIssueText(state: FeedbackState): (issue: DraftIssue) => string {
  const t = useTranslations('Feedback');
  const tPartners = useTranslations('Partners.report');
  const { options } = state;
  return (issue) =>
    ({
      ratingRequired: () => t('rating.required'),
      tagsInvalid: () => t('tags.invalid', { max: options.maxTags }),
      commentTooLong: () => t('comment.tooLong', { max: options.commentMax }),
      commentHtml: () => t('comment.html'),
      studyAgainInvalid: () => t('studyAgain.invalid'),
      reportUserRequired: () => t('report.whoRequired'),
      reportReasonRequired: () => tPartners('reasonRequired'),
      reportDetailsTooLong: () => t('report.detailsTooLong', { max: options.reportDetailsMax }),
    })[issue]();
}

/**
 * The feedback form: overall rating (required), what stood out, whether you'd study with
 * them again, a private comment and, tucked away, Report a problem. Nothing takes focus when
 * it opens; after a refused send, focus moves to the first field to fix (never raising the
 * keyboard on a touch screen).
 */
export function FeedbackForm({ state, mode, onSaved, onCancel }: FeedbackFormProps) {
  const t = useTranslations('Feedback');
  const queryClient = useQueryClient();
  const save = useSaveFeedback(state.sessionId);
  const issueText = useIssueText(state);
  const [draft, setDraft] = useState<FeedbackDraft>(() => draftOf(state));
  const [issues, setIssues] = useState<DraftIssues>({});
  const [problem, setProblem] = useState<{ kind: FeedbackProblem; reference: string | null }>();

  const formRef = useRef<HTMLFormElement>(null);

  const focusFirst = (found: DraftIssues) => {
    const first = FIELD_ORDER.find((field) => found[field]);
    const box = first
      ? formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)
      : null;
    if (!box) return;
    const target = box.matches('input, textarea, button')
      ? box
      : box.querySelector<HTMLElement>('input:not([disabled]), textarea, button:not([disabled])');
    focusWithoutKeyboard(target);
  };

  const update = (next: Partial<FeedbackDraft>) => {
    setDraft((current) => ({ ...current, ...next }));
    // Fixing a field takes its message away.
    setIssues((current) => {
      const remaining = { ...current };
      if ('rating' in next) delete remaining.rating;
      if ('tags' in next) delete remaining.tags;
      if ('comment' in next) delete remaining.comment;
      if ('studyAgain' in next) delete remaining.studyAgain;
      if ('report' in next) {
        delete remaining.reportUser;
        delete remaining.reportReason;
        delete remaining.reportDetails;
      }
      return remaining;
    });
  };

  const submit = () => {
    setProblem(undefined);
    const found = issuesOf(draft, state);
    if (Object.keys(found).length > 0) {
      setIssues(found);
      focusFirst(found);
      return;
    }
    const input = inputOf(draft, state);
    save.mutate(
      { mode, input },
      {
        onSuccess: (saved) => onSaved(saved, input.report !== undefined),
        onError: (error) => {
          const kind = feedbackProblemOf(error);
          if (kind === 'invalid') {
            const apiIssues: DraftIssues = {};
            for (const field of fieldsWithErrors(error)) {
              apiIssues[field] = issueForApiField(field, draft);
            }
            setIssues(apiIssues);
            focusFirst(apiIssues);
          }
          setProblem({ kind, reference: referenceOf(error) });
          if (isStaleProblem(kind) || kind === 'alreadyReported') {
            void queryClient.invalidateQueries({ queryKey: feedbackKeys.session(state.sessionId) });
          }
        },
      },
    );
  };

  const isMany = state.partners.length > 1;
  const firstName = state.partners[0]?.firstName ?? '';

  return (
    <form
      ref={formRef}
      noValidate
      aria-busy={save.isPending || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) submit();
      }}
      className="flex flex-col gap-4 md:gap-5"
    >
      <Section>
        <StarRatingInput
          value={draft.rating}
          onChange={(rating) => update({ rating })}
          error={issues.rating ? issueText(issues.rating) : null}
        />
      </Section>

      <Section>
        <TagPicker
          state={state}
          chosen={draft.tags}
          onChange={(tags) => update({ tags })}
          error={issues.tags ? issueText(issues.tags) : null}
        />
      </Section>

      <Section>
        <StudyAgain
          question={
            isMany ? t('studyAgain.questionMany') : t('studyAgain.questionOne', { firstName })
          }
          value={draft.studyAgain}
          onChange={(studyAgain) => update({ studyAgain })}
          error={issues.studyAgain ? issueText(issues.studyAgain) : null}
        />
      </Section>

      <Section>
        <CommentField
          value={draft.comment}
          max={state.options.commentMax}
          privacy={isMany ? t('comment.privacyMany') : t('comment.privacyOne')}
          onChange={(comment) => update({ comment })}
          error={issues.comment ? issueText(issues.comment) : null}
        />
      </Section>

      <ReportProblem
        partners={state.partners}
        reasons={state.options.reportReasons}
        detailsMax={state.options.reportDetailsMax}
        draft={draft.report}
        onChange={(report) => update({ report })}
        isAlreadyReported={state.feedback?.reported === true}
        errors={{
          ...(issues.reportUser ? { reportUser: issueText(issues.reportUser) } : {}),
          ...(issues.reportReason ? { reportReason: issueText(issues.reportReason) } : {}),
          ...(issues.reportDetails ? { reportDetails: issueText(issues.reportDetails) } : {}),
        }}
      />

      {problem ? (
        <Alert
          tone="danger"
          title={t('problemTitle')}
          isScrolledIntoView
          footnote={
            problem.reference && problem.kind === 'other'
              ? t('reference', { reference: problem.reference })
              : undefined
          }
          {...(problem.kind === 'offline' ? { icon: 'wifi-off' as const } : {})}
        >
          {t(`problems.${problem.kind}`)}
        </Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} className="max-md:w-full">
            {t('cancelEdit')}
          </Button>
        ) : null}
        <Button
          type="submit"
          aria-busy={save.isPending || undefined}
          disabled={save.isPending}
          className="max-md:w-full"
        >
          {mode === 'edit' ? t('save') : t('submit')}
        </Button>
      </div>
    </form>
  );
}

function Section({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:p-6">
      {children}
    </section>
  );
}

type TagPickerProps = {
  state: FeedbackState;
  chosen: readonly FeedbackTag[];
  onChange: (tags: FeedbackTag[]) => void;
  error: string | null;
};

/** Toggle chips in two groups; once the most are chosen, the others wait. */
function TagPicker({ state, chosen, onChange, error }: TagPickerProps) {
  const t = useTranslations('Feedback.tags');
  const titleId = useId();
  const countId = useId();
  const { maxTags, tags: offered } = state.options;
  const isFull = chosen.length >= maxTags;
  const toggle = (tag: FeedbackTag) =>
    onChange(chosen.includes(tag) ? chosen.filter((entry) => entry !== tag) : [...chosen, tag]);
  const groups = [
    { key: 'well', tags: POSITIVE_TAGS.filter((tag) => offered.includes(tag)) },
    { key: 'better', tags: IMPROVE_TAGS.filter((tag) => offered.includes(tag)) },
  ] as const;

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-field="tags"
      aria-describedby={countId}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="text-body-lg font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={countId} aria-live="polite" className="text-caption text-fg-tertiary">
          {isFull
            ? t('limit', { max: maxTags })
            : t('count', { count: chosen.length, max: maxTags })}
        </p>
      </div>
      {groups.map((group) =>
        group.tags.length === 0 ? null : (
          <div key={group.key} className="flex flex-col gap-2">
            <h3 className="text-body-sm font-medium text-fg-secondary">{t(group.key)}</h3>
            <ul className="flex flex-wrap gap-2">
              {group.tags.map((tag) => {
                const isOn = chosen.includes(tag);
                return (
                  <li key={tag}>
                    <button
                      type="button"
                      aria-pressed={isOn}
                      disabled={!isOn && isFull}
                      onClick={() => toggle(tag)}
                      className={cn(
                        'inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-body-sm font-medium md:h-9 md:px-3',
                        'transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100',
                        'focus-visible:shadow-focus focus-visible:outline-none',
                        'disabled:cursor-not-allowed disabled:opacity-50',
                        isOn
                          ? 'border-focus bg-brand-soft text-fg'
                          : 'border-line-strong bg-surface text-fg-secondary hover:bg-subtle',
                      )}
                    >
                      {isOn ? (
                        <ShellIcon name="check" size={14} className="animate-pop text-link" />
                      ) : null}
                      {t(`names.${tag}`)}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ),
      )}
      {error ? <FieldMessage>{error}</FieldMessage> : null}
    </div>
  );
}

type StudyAgainProps = {
  question: string;
  value: StudyAgainChoice;
  onChange: (value: StudyAgainChoice) => void;
  error: string | null;
};

function StudyAgain({ question, value, onChange, error }: StudyAgainProps) {
  const t = useTranslations('Feedback.studyAgain');
  const labelId = useId();
  return (
    <div data-field="studyAgain" className="flex flex-col gap-3">
      <h2 id={labelId} className="text-body-lg font-semibold text-fg">
        {question}
      </h2>
      <SegmentedControl<StudyAgainChoice>
        labelledBy={labelId}
        options={[
          { value: 'yes', label: t('yes') },
          { value: 'no', label: t('no') },
          { value: 'skip', label: t('skip') },
        ]}
        value={value}
        onChange={onChange}
        className="w-full md:max-w-[360px]"
      />
      {error ? <FieldMessage>{error}</FieldMessage> : null}
    </div>
  );
}

type CommentFieldProps = {
  value: string;
  max: number;
  privacy: string;
  onChange: (value: string) => void;
  error: string | null;
};

function CommentField({ value, max, privacy, onChange, error }: CommentFieldProps) {
  const t = useTranslations('Feedback.comment');
  const fieldId = useId();
  const privacyId = useId();
  const countId = useId();
  const errorId = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="text-body-lg font-semibold text-fg">
        {t('label')}
      </label>
      <p id={privacyId} className="flex items-start gap-2 text-body-sm text-fg-secondary">
        <ShellIcon name="info" size={16} className="mt-0.5 text-icon-brand" />
        {privacy}
      </p>
      <textarea
        data-field="comment"
        id={fieldId}
        value={value}
        maxLength={max}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('placeholder')}
        aria-invalid={error ? true : undefined}
        aria-describedby={cn(privacyId, countId, error && errorId)}
        className={cn(TEXTAREA, 'h-[120px] md:h-[140px]', error && 'border-danger')}
      />
      <div className="flex items-start justify-between gap-3">
        {error ? <FieldMessage id={errorId}>{error}</FieldMessage> : <span />}
        <span id={countId} className="shrink-0 text-caption text-fg-tertiary">
          {t('count', { count: value.length, max })}
        </span>
      </div>
    </div>
  );
}
