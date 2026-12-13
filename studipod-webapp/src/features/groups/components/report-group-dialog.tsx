'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { notify } from '@/components/ui/toast';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import {
  GROUP_REPORT_REASONS,
  GROUP_RULES,
  type GroupReport,
  type GroupReportReason,
} from '../api';
import { useReportGroup } from '../hooks/use-groups';
import { groupProblemOf } from '../lib/group-problems';
import { useGroupToasts } from './group-bits';

/**
 * The group being reported. `id` is null for the built-in sample (no API): the report only
 * shows its toast. Members can also leave in the same step.
 */
export type ReportGroupTarget = { id: string | null; name: string; isMember: boolean };

type ReportGroupDialogProps = {
  target: ReportGroupTarget | null;
  isSending: boolean;
  onCancel: () => void;
  onSend: (report: GroupReport) => void;
};

/**
 * Report group: what's wrong with it (Spam, Harassment, Offensive, Something else), details
 * for Something else (up to 500 characters), and Also leave this group for members.
 * Centred on every screen.
 */
export function ReportGroupDialog({ target, isSending, onCancel, onSend }: ReportGroupDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  // Keeps the form on screen while the popup fades out.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);
  return (
    <Dialog
      open={target !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isSending ? undefined : onCancel}
      className="md:max-h-[calc(100dvh-48px)] md:w-[500px] md:overflow-y-auto"
    >
      {shown ? (
        <ReportGroupForm
          key={`${shown.id ?? 'sample'}-${shown.name}`}
          target={shown}
          titleId={titleId}
          bodyId={bodyId}
          isSending={isSending}
          onCancel={onCancel}
          onSend={onSend}
        />
      ) : null}
    </Dialog>
  );
}

type ReportGroupFormProps = Omit<ReportGroupDialogProps, 'target'> & {
  target: ReportGroupTarget;
  titleId: string;
  bodyId: string;
};

function ReportGroupForm({
  target,
  titleId,
  bodyId,
  isSending,
  onCancel,
  onSend,
}: ReportGroupFormProps) {
  const t = useTranslations('Groups.report');
  const reasonLabelId = useId();
  const detailsId = useId();
  const counterId = useId();
  const reasonErrorId = useId();
  const detailsErrorId = useId();
  const [reason, setReason] = useState<GroupReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoLeave, setAlsoLeave] = useState(false);
  const [error, setError] = useState<'reason' | 'details' | null>(null);

  return (
    <form
      noValidate
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (isSending) return;
        if (!reason) {
          setError('reason');
          event.currentTarget.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
          return;
        }
        if (reason === 'other' && !details.trim()) {
          setError('details');
          focusWithoutKeyboard(event.currentTarget.querySelector<HTMLTextAreaElement>('textarea'));
          return;
        }
        onSend({
          reason,
          ...(reason === 'other' ? { details: details.trim() } : {}),
          ...(target.isMember ? { alsoLeave } : {}),
        });
      }}
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md break-words text-fg-secondary">
          {t('body', { name: target.name })}
        </p>
      </div>

      <fieldset
        aria-labelledby={reasonLabelId}
        aria-describedby={error === 'reason' ? reasonErrorId : undefined}
        aria-invalid={error === 'reason' || undefined}
        className="flex flex-col gap-2"
      >
        <legend id={reasonLabelId} className="mb-2 text-body-md font-medium text-fg">
          {t('reason')}
        </legend>
        {GROUP_REPORT_REASONS.map((value, index) => (
          <ReasonOption
            key={value}
            value={value}
            isChecked={reason === value}
            isInvalid={error === 'reason'}
            isFirst={index === 0}
            onChoose={() => {
              setReason(value);
              setError(null);
            }}
          >
            {t(`reasons.${value}`)}
          </ReasonOption>
        ))}
        {error === 'reason' ? (
          <FieldMessage id={reasonErrorId}>{t('reasonRequired')}</FieldMessage>
        ) : null}
      </fieldset>

      {reason === 'other' ? (
        <div className="flex animate-enter flex-col gap-2 motion-reduce:animate-fade-in">
          <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
            {t('details')}
          </label>
          <textarea
            id={detailsId}
            value={details}
            maxLength={GROUP_RULES.reportDetailsMax}
            aria-invalid={error === 'details' || undefined}
            aria-describedby={cn(counterId, error === 'details' && detailsErrorId)}
            onChange={(event) => {
              setDetails(event.target.value);
              if (error === 'details') setError(null);
            }}
            className={cn(TEXTAREA, 'h-[88px]', error === 'details' && 'border-danger')}
          />
          <div className="flex items-start justify-between gap-3">
            {error === 'details' ? (
              <FieldMessage id={detailsErrorId} className="w-auto flex-1">
                {t('detailsRequired')}
              </FieldMessage>
            ) : (
              <span />
            )}
            <span id={counterId} className="shrink-0 text-caption text-fg-tertiary">
              {t('counter', { count: details.length, max: GROUP_RULES.reportDetailsMax })}
            </span>
          </div>
        </div>
      ) : null}

      {target.isMember ? (
        <Checkbox
          label={t('alsoLeave')}
          checked={alsoLeave}
          onChange={(event) => setAlsoLeave(event.target.checked)}
        />
      ) : null}
      <p className="text-caption text-fg-tertiary">{t('note')}</p>

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={isSending}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          variant="danger"
          size="md"
          isLoading={isSending}
          loadingLabel={t('sending')}
          className="max-md:h-12"
        >
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}

function ReasonOption({
  value,
  isChecked,
  isInvalid,
  isFirst,
  onChoose,
  children,
}: {
  value: GroupReportReason;
  isChecked: boolean;
  isInvalid: boolean;
  isFirst: boolean;
  onChoose: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-body-sm text-fg md:min-h-10',
        'transition-[border-color,background-color] duration-150 ease-out has-focus-visible:shadow-focus',
        isChecked ? 'border-focus bg-brand-soft' : 'border-line hover:border-line-strong',
        isInvalid && 'border-danger',
      )}
    >
      <input
        type="radio"
        name="group-report-reason"
        value={value}
        checked={isChecked}
        data-autofocus={isFirst || undefined}
        onChange={onChoose}
        className="size-4 shrink-0 cursor-pointer accent-action-primary"
      />
      {children}
    </label>
  );
}

/**
 * Report group from anywhere (the group's page, Group info in Messages): the popup, the
 * request, and the toasts. Already reported gets a friendly note; other refusals say why and
 * keep the popup open. `onLeft` runs when the report also left the group.
 */
export function useReportGroupFlow({
  onLeft,
}: { onLeft?: (target: ReportGroupTarget) => void } = {}) {
  const t = useTranslations('Groups');
  const toasts = useGroupToasts();
  const report = useReportGroup();
  const [target, setTarget] = useState<ReportGroupTarget | null>(null);
  const close = () => setTarget(null);

  const done = (sent: ReportGroupTarget, alsoLeave: boolean) => {
    close();
    toasts.success(
      'reported',
      t('toasts.reportedTitle'),
      t(alsoLeave ? 'toasts.reportedLeftBody' : 'toasts.reportedBody', { name: sent.name }),
    );
    if (alsoLeave) onLeft?.(sent);
  };

  const send = (sent: ReportGroupTarget, input: GroupReport) => {
    const alsoLeave = input.alsoLeave === true;
    if (sent.id === null) {
      done(sent, alsoLeave);
      return;
    }
    report.mutate(
      { id: sent.id, report: input },
      {
        onSuccess: () => done(sent, alsoLeave),
        onError: (error) => {
          if (groupProblemOf(error) !== 'alreadyReported') {
            toasts.failed('reported', error);
            return;
          }
          close();
          notify.info({
            id: 'groups-reported',
            title: t('toasts.alreadyReportedTitle'),
            description: t('toasts.alreadyReportedBody', { name: sent.name }),
            dismissLabel: t('toastDismiss'),
          });
        },
      },
    );
  };

  const dialog: ReactNode = (
    <ReportGroupDialog
      target={target}
      isSending={report.isPending}
      onCancel={close}
      onSend={(input) => {
        if (target) send(target, input);
      }}
    />
  );

  return { open: setTarget, dialog };
}
