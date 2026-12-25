'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import {
  RESOURCE_REPORT_REASONS,
  RESOURCE_RULES,
  type Resource,
  type ResourceReport,
  type ResourceReportReason,
} from '../api';
import { useReportResource } from '../hooks/use-resources';
import { resourceProblemOf } from '../lib/resource-files';
import { useResourceToasts } from './resource-bits';

type Target = Pick<Resource, 'id' | 'title'>;

/** Report resource: what's wrong (Something else needs details). Centred on every screen. */
export function ReportResourceDialog({
  target,
  isSending,
  onCancel,
  onSend,
}: {
  target: Target | null;
  isSending: boolean;
  onCancel: () => void;
  onSend: (report: ResourceReport) => void;
}) {
  const titleId = useId();
  const bodyId = useId();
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
        <ReportForm
          key={shown.id}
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

function ReportForm({
  target,
  titleId,
  bodyId,
  isSending,
  onCancel,
  onSend,
}: {
  target: Target;
  titleId: string;
  bodyId: string;
  isSending: boolean;
  onCancel: () => void;
  onSend: (report: ResourceReport) => void;
}) {
  const t = useTranslations('Resources.report');
  const detailsId = useId();
  const counterId = useId();
  const reasonErrorId = useId();
  const detailsErrorId = useId();
  const [reason, setReason] = useState<ResourceReportReason | null>(null);
  const [details, setDetails] = useState('');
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
          return;
        }
        if (reason === 'other' && !details.trim()) {
          setError('details');
          focusWithoutKeyboard(event.currentTarget.querySelector<HTMLTextAreaElement>('textarea'));
          return;
        }
        onSend({ reason, ...(reason === 'other' ? { details: details.trim() } : {}) });
      }}
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md break-words text-fg-secondary">
          {t('body', { title: target.title })}
        </p>
      </div>
      <fieldset
        aria-describedby={error === 'reason' ? reasonErrorId : undefined}
        className="flex flex-col gap-2"
      >
        <legend className="mb-2 text-body-md font-medium text-fg">{t('reason')}</legend>
        {RESOURCE_REPORT_REASONS.map((value) => (
          <label
            key={value}
            className={cn(
              'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-body-sm text-fg md:min-h-10',
              'transition-[border-color,background-color] duration-150 ease-out has-focus-visible:shadow-focus',
              reason === value
                ? 'border-focus bg-brand-soft'
                : 'border-line hover:border-line-strong',
              error === 'reason' && 'border-danger',
            )}
          >
            <input
              type="radio"
              name="resource-report-reason"
              value={value}
              checked={reason === value}
              onChange={() => {
                setReason(value);
                setError(null);
              }}
              className="size-4 shrink-0 cursor-pointer accent-action-primary"
            />
            {t(`reasons.${value}`)}
          </label>
        ))}
        {error === 'reason' ? (
          <FieldMessage id={reasonErrorId}>{t('reasonRequired')}</FieldMessage>
        ) : null}
      </fieldset>
      {reason === 'other' ? (
        <div className="flex animate-enter flex-col gap-2">
          <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
            {t('details')}
          </label>
          <textarea
            id={detailsId}
            value={details}
            maxLength={RESOURCE_RULES.reportDetailsMax}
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
              {t('counter', { count: details.length, max: RESOURCE_RULES.reportDetailsMax })}
            </span>
          </div>
        </div>
      ) : null}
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

/** Report from the resource's page: the popup, the request and the toasts. */
export function useReportResourceFlow() {
  const t = useTranslations('Resources.toasts');
  const toasts = useResourceToasts();
  const report = useReportResource();
  const [target, setTarget] = useState<Target | null>(null);
  const close = () => setTarget(null);
  const dialog = (
    <ReportResourceDialog
      target={target}
      isSending={report.isPending}
      onCancel={close}
      onSend={(input) => {
        if (!target) return;
        const sent = target;
        report.mutate(
          { id: sent.id, report: input },
          {
            onSuccess: () => {
              close();
              toasts.success(
                'reported',
                t('reportedTitle'),
                t('reportedBody', { title: sent.title }),
              );
            },
            onError: (error) => {
              if (resourceProblemOf(error) !== 'alreadyReported') {
                toasts.failed('reported', error);
                return;
              }
              close();
              toasts.info(
                'reported',
                t('alreadyReportedTitle'),
                t('alreadyReportedBody', { title: sent.title }),
              );
            },
          },
        );
      }}
    />
  );
  return { open: setTarget, dialog };
}
