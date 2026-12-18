'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { Avatar } from '@/features/app-shell/components/avatar';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, REPORT_DETAILS_MAX, type PersonId } from '../lib/sample-messages';
import { nameOf } from './thread-items';

export const MESSAGE_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type MessageReportReason = (typeof MESSAGE_REPORT_REASONS)[number];

export type ReportedMessage = { id: string; from: PersonId; text: string; time: string };
export type MessageReport = { reason: MessageReportReason; details: string; alsoBlock: boolean };

type ReportMessageDialogProps = {
  message: ReportedMessage | null;
  /** In a group, blocking the writer isn't offered here. */
  canBlock: boolean;
  onCancel: () => void;
  onSend: (message: ReportedMessage, report: MessageReport) => void;
  onClosed?: () => void;
};

/**
 * Report this message (design "report message (popup)"): the message quoted, what's wrong
 * with it, details for Something else, and Also block. Centred on every screen.
 */
export function ReportMessageDialog({
  message,
  canBlock,
  onCancel,
  onSend,
  onClosed,
}: ReportMessageDialogProps) {
  const titleId = useId();
  // Keeps the message on screen while the popup fades out.
  const [shown, setShown] = useState(message);
  if (message && message !== shown) setShown(message);
  return (
    <Dialog
      open={message !== null}
      labelledBy={titleId}
      onDismiss={onCancel}
      onClosed={onClosed}
      className="md:max-h-[calc(100dvh-48px)] md:w-[500px] md:overflow-y-auto"
    >
      {shown ? (
        <ReportForm
          key={shown.id}
          message={shown}
          canBlock={canBlock}
          titleId={titleId}
          onCancel={onCancel}
          onSend={onSend}
        />
      ) : null}
    </Dialog>
  );
}

type ReportFormProps = Omit<ReportMessageDialogProps, 'message' | 'onClosed'> & {
  message: ReportedMessage;
  titleId: string;
};

function ReportForm({ message, canBlock, titleId, onCancel, onSend }: ReportFormProps) {
  const t = useTranslations('Messages.report');
  const tm = useTranslations('Messages');
  const reasonLabelId = useId();
  const detailsId = useId();
  const reasonErrorId = useId();
  const detailsErrorId = useId();
  const [reason, setReason] = useState<MessageReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [error, setError] = useState<'reason' | 'details' | null>(null);
  const sender = personOf(message.from);
  const name = nameOf(message.from);

  return (
    <form
      noValidate
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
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
        onSend(message, {
          reason,
          details: reason === 'other' ? details.trim() : '',
          alsoBlock: canBlock && alsoBlock,
        });
      }}
    >
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('title')}
      </h2>

      <figure className="flex gap-3 rounded-lg bg-subtle p-3">
        <Avatar
          initials={sender.initials}
          tone={sender.tone}
          photoUrl={sender.photoUrl}
          size={28}
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <figcaption className="text-caption text-fg-tertiary">
            {t('meta', { name, time: formatClock(message.time) })}
          </figcaption>
          <blockquote className="text-body-sm break-words text-fg">{message.text}</blockquote>
        </div>
      </figure>

      <fieldset
        aria-labelledby={reasonLabelId}
        aria-describedby={error === 'reason' ? reasonErrorId : undefined}
        aria-invalid={error === 'reason' || undefined}
        className="flex flex-col gap-2"
      >
        <legend id={reasonLabelId} className="mb-2 text-body-md font-medium text-fg">
          {t('reason')}
        </legend>
        {MESSAGE_REPORT_REASONS.map((value, index) => {
          const isChecked = reason === value;
          return (
            <label
              key={value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-body-sm text-fg md:min-h-10',
                'transition-[border-color,background-color] duration-150 ease-out has-focus-visible:shadow-focus',
                isChecked ? 'border-focus bg-brand-soft' : 'border-line hover:border-line-strong',
                error === 'reason' && 'border-danger',
              )}
            >
              <input
                type="radio"
                name="message-report-reason"
                value={value}
                checked={isChecked}
                data-autofocus={index === 0 || undefined}
                onChange={() => {
                  setReason(value);
                  setError(null);
                }}
                className="size-4 shrink-0 cursor-pointer accent-action-primary"
              />
              {t(`reasons.${value}`)}
            </label>
          );
        })}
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
            maxLength={REPORT_DETAILS_MAX}
            aria-invalid={error === 'details' || undefined}
            aria-describedby={error === 'details' ? detailsErrorId : undefined}
            onChange={(event) => {
              setDetails(event.target.value);
              if (error === 'details') setError(null);
            }}
            className={cn(TEXTAREA, 'h-[88px]', error === 'details' && 'border-danger')}
          />
          {error === 'details' ? (
            <FieldMessage id={detailsErrorId}>{t('detailsRequired')}</FieldMessage>
          ) : null}
        </div>
      ) : null}

      {canBlock ? (
        <Checkbox
          label={t('alsoBlock', { name })}
          checked={alsoBlock}
          onChange={(event) => setAlsoBlock(event.target.checked)}
        />
      ) : null}
      <p className="text-caption text-fg-tertiary">{t('note')}</p>

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onCancel}
          className="max-md:h-12"
        >
          {tm('cancel')}
        </Button>
        <Button type="submit" variant="danger" size="md" className="max-md:h-12">
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}
