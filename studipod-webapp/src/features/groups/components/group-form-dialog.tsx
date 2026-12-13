'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { RadioCard } from '@/components/ui/radio-card';
import { SelectField, type SelectOption } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useMyExams } from '@/features/examinations/hooks/use-exams';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import {
  GROUP_RULES,
  GROUP_VISIBILITIES,
  type CantCreateReason,
  type GroupDetail,
  type GroupVisibility,
  type NewGroup,
} from '../api';
import { useCreateGroup, useUpdateGroup } from '../hooks/use-groups';
import { fieldIssues, groupProblemOf } from '../lib/group-problems';
import { useGroupToasts } from './group-bits';

/** No exam (invite-only groups may have none). */
const NO_EXAM = '';

/** The form's rules, the same as the API's: errors are message keys under `Groups.form`. */
export const groupFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'nameRequired')
      .min(GROUP_RULES.nameMin, 'nameLength')
      .max(GROUP_RULES.nameMax, 'nameLength'),
    description: z.string().trim().max(GROUP_RULES.descriptionMax, 'descriptionLength'),
    examId: z.string(),
    visibility: z.enum(GROUP_VISIBILITIES),
  })
  .refine((form) => form.visibility !== 'open' || form.examId !== NO_EXAM, {
    path: ['examId'],
    message: 'examRequired',
  });

export type GroupForm = z.input<typeof groupFormSchema>;
type FieldName = 'name' | 'description' | 'examId';
type Errors = Partial<Record<FieldName, string>>;

/** The form's errors as `Groups.form` keys; none when it's ready to send. */
export function validateGroupForm(form: GroupForm): Errors {
  const result = groupFormSchema.safeParse(form);
  if (result.success) return {};
  const errors: Errors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if ((field === 'name' || field === 'description' || field === 'examId') && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return errors;
}

/** The API's field issue in the form's words. */
const API_ISSUES: Record<FieldName, Record<string, string>> = {
  name: {},
  description: {},
  examId: { required: 'examRequired', unknown: 'examUnknown' },
};
const FALLBACK: Record<FieldName, string> = {
  name: 'nameLength',
  description: 'descriptionLength',
  examId: 'examUnknown',
};

type GroupFormDialogProps = {
  open: boolean;
  /** Edit this group; without it, a new group is created. */
  group?: GroupDetail;
  onClose: () => void;
  onDone: (group: GroupDetail) => void;
  /** Creating was refused for the candidate's account (plan, email, limit): explain it. */
  onBlocked?: (reason: CantCreateReason) => void;
};

/** Account problems Create group explains in its own popup rather than in the form. */
const GATE_PROBLEMS: Partial<Record<string, CantCreateReason>> = {
  planRequired: 'planRequired',
  emailNotVerified: 'emailNotVerified',
  limitReached: 'groupLimit',
};

/**
 * Create a group, or edit one (owner and moderators): name (3 to 60), about (up to 500, with
 * a counter), exam (required for open groups) and who can join. Mistakes show under each
 * field; the API's answers too.
 */
export function GroupFormDialog({ open, group, onClose, onDone, onBlocked }: GroupFormDialogProps) {
  const titleId = useId();
  // Each opening starts from the group as it is (or empty).
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((value) => value + 1);
  }
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:max-h-[calc(100dvh-48px)] md:w-[520px] md:overflow-y-auto"
    >
      <GroupFormBody
        key={session}
        titleId={titleId}
        group={group}
        onClose={onClose}
        onDone={onDone}
        onBlocked={onBlocked}
      />
    </Dialog>
  );
}

function initialForm(group?: GroupDetail): GroupForm {
  return {
    name: group?.name ?? '',
    description: group?.description ?? '',
    examId: group?.exam?.id ?? NO_EXAM,
    visibility: group?.visibility ?? 'open',
  };
}

function GroupFormBody({
  titleId,
  group,
  onClose,
  onDone,
  onBlocked,
}: Omit<GroupFormDialogProps, 'open'> & { titleId: string }) {
  const t = useTranslations('Groups.form');
  const tp = useTranslations('Groups.problems');
  const toasts = useGroupToasts();
  const descriptionId = useId();
  const counterId = useId();
  const visibilityId = useId();
  const exams = useMyExams();
  const create = useCreateGroup();
  const update = useUpdateGroup(group?.id ?? '');
  const mutation = group ? update : create;
  const [form, setForm] = useState<GroupForm>(() => initialForm(group));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const examOptions: SelectOption[] = [
    ...(form.visibility === 'inviteOnly' ? [{ value: NO_EXAM, label: t('examNone') }] : []),
    ...(exams.data ?? []).map((exam) => ({ value: exam.id, label: exam.name })),
  ];
  // The group's exam stays choosable even if it left My exams.
  if (group?.exam && !examOptions.some((option) => option.value === group.exam?.id)) {
    examOptions.push({ value: group.exam.id, label: group.exam.name });
  }
  const hasExams = examOptions.some((option) => option.value !== NO_EXAM);

  const change = (patch: Partial<GroupForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as FieldName];
      if (patch.visibility) delete next.examId;
      return next;
    });
    setFormError(null);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateGroupForm(form);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      const first = (['name', 'description', 'examId'] as const).find((field) => found[field]);
      focusWithoutKeyboard(
        event.currentTarget.querySelector<HTMLElement>(
          `[data-field="${first}"] input, [data-field="${first}"] textarea, [data-field="${first}"] button`,
        ),
      );
      return;
    }
    const name = form.name.trim();
    const description = form.description.trim();
    const payload: NewGroup = {
      name,
      visibility: form.visibility,
      ...(description ? { description } : {}),
      ...(form.examId ? { examId: form.examId } : {}),
    };
    const onError = (error: unknown) => {
      const issues = fieldIssues(error);
      const mapped: Errors = {};
      for (const field of Object.keys(issues) as FieldName[]) {
        mapped[field] = API_ISSUES[field][issues[field] ?? ''] ?? FALLBACK[field];
      }
      if (Object.keys(mapped).length > 0) {
        setErrors(mapped);
        return;
      }
      const problem = groupProblemOf(error);
      const gate = GATE_PROBLEMS[problem];
      if (gate && !group && onBlocked) {
        onBlocked(gate);
        return;
      }
      setFormError(problem);
    };
    if (group) {
      update.mutate(
        {
          name,
          description: description || null,
          examId: form.examId || null,
          visibility: form.visibility,
        },
        {
          onSuccess: (saved) => {
            toasts.success('saved', t('savedTitle'), t('savedBody'));
            onDone(saved);
          },
          onError,
        },
      );
      return;
    }
    create.mutate(payload, {
      onSuccess: (created) => {
        toasts.success('created', t('createdTitle', { name: created.name }), t('createdBody'));
        onDone(created);
      },
      onError,
    });
  };

  const isBusy = mutation.isPending;
  const visibilityHint = (value: GroupVisibility) =>
    value === 'open' ? t('openHint') : t('inviteOnlyHint');

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {group ? t('editTitle') : t('createTitle')}
        </h2>
        {group ? null : <p className="text-body-sm text-fg-secondary">{t('createIntro')}</p>}
      </div>

      <div data-field="name">
        <TextField
          label={t('name')}
          placeholder={t('namePlaceholder')}
          value={form.name}
          maxLength={GROUP_RULES.nameMax}
          autoComplete="off"
          data-autofocus
          onChange={(event) => change({ name: event.target.value })}
          error={errors.name ? t(errors.name as 'nameLength') : undefined}
        />
      </div>

      <div data-field="description" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={descriptionId} className="text-body-md font-medium text-fg">
            {t('description')}
          </label>
          <span className="text-caption text-fg-tertiary">{t('descriptionOptional')}</span>
        </div>
        <textarea
          id={descriptionId}
          value={form.description}
          maxLength={GROUP_RULES.descriptionMax}
          placeholder={t('descriptionPlaceholder')}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={counterId}
          onChange={(event) => change({ description: event.target.value })}
          className={cn(TEXTAREA, 'h-[96px]', errors.description && 'border-danger')}
        />
        <div className="flex items-start justify-between gap-3">
          {errors.description ? (
            <FieldMessage>{t(errors.description as 'descriptionLength')}</FieldMessage>
          ) : (
            <span />
          )}
          <span
            id={counterId}
            aria-live="polite"
            className="shrink-0 text-caption text-fg-tertiary"
          >
            {t('descriptionCount', {
              count: form.description.length,
              max: GROUP_RULES.descriptionMax,
            })}
          </span>
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend id={visibilityId} className="mb-2 text-body-md font-medium text-fg">
          {t('visibility')}
        </legend>
        <div className="flex flex-col gap-2 md:flex-row">
          {GROUP_VISIBILITIES.map((value) => (
            <RadioCard
              key={value}
              name="group-visibility"
              value={value}
              checked={form.visibility === value}
              onChange={() => change({ visibility: value })}
              title={value === 'open' ? t('openTitle') : t('inviteOnlyTitle')}
              description={visibilityHint(value)}
              className="md:flex-1 md:items-start"
            />
          ))}
        </div>
      </fieldset>

      <div data-field="examId" className="flex flex-col gap-2">
        <SelectField
          label={t('exam')}
          hint={form.visibility === 'inviteOnly' ? t('examOptional') : undefined}
          placeholder={t('examPlaceholder')}
          sheetTitle={t('examSheet')}
          closeLabel={t('close')}
          isCentredOnPhone
          options={examOptions}
          value={form.examId === NO_EXAM && form.visibility === 'open' ? null : form.examId}
          onChange={(examId) => change({ examId })}
          error={errors.examId ? t(errors.examId as 'examRequired') : undefined}
        />
        {!hasExams && exams.isSuccess ? (
          <p className="text-caption text-fg-tertiary">{t('noExams')}</p>
        ) : null}
      </div>

      {formError ? (
        <p
          role="alert"
          className="animate-fade-in rounded-lg bg-danger-bg px-3 py-2 text-body-sm text-danger-fg"
        >
          {tp(formError as 'other', { limit: 50, count: 0 })}
        </p>
      ) : null}

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onClose}
          disabled={isBusy}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          isLoading={isBusy}
          loadingLabel={group ? t('saving') : t('creating')}
          className="max-md:h-12"
        >
          {group ? t('save') : t('create')}
        </Button>
      </DialogActions>
    </form>
  );
}
