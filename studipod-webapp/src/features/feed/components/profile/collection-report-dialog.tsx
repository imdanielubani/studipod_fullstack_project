'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { RadioCard } from '@/components/ui/radio-card';
import { notify } from '@/components/ui/toast';
import { isApiError } from '@/lib/api/api-error';

import {
  COLLECTION_REPORT_REASONS,
  type ApiCollection,
  type CollectionReportReason,
} from '../../api/collections';
import { useReportCollection } from '../../hooks/use-collection-queries';

const NOTE_MAX = 1000;

/** The words each reason shows: the post report's, with comments' wording for private details. */
const REASON_LABEL = {
  patient: 'sharingPatient',
  liveExam: 'sharingLiveExam',
  harassment: 'harassment',
  spam: 'spam',
  other: 'other',
} as const satisfies Record<CollectionReportReason, string>;

type FormProps = {
  collection: ApiCollection;
  ownerName: string;
  titleId: string;
  bodyId: string;
  onClose: () => void;
};

function ReportForm({ collection, ownerName, titleId, bodyId, onClose }: FormProps) {
  const t = useTranslations('Feed.Report');
  const tc = useTranslations('Feed.Collections');
  const toastCopy = useTranslations('Feed.Toasts');
  const report = useReportCollection();
  const errorId = useId();
  const detailsId = useId();
  const [reason, setReason] = useState<CollectionReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [hasError, setHasError] = useState(false);
  const dismissLabel = toastCopy('dismiss');

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!reason) {
      setHasError(true);
      return;
    }
    const note = details.trim();
    try {
      await report.mutateAsync({
        id: collection.id,
        report: { reason, ...(note ? { note } : {}) },
      });
      notify.success({
        id: 'reported',
        title: toastCopy('reportedTitle'),
        description: tc('toasts.reported', { name: ownerName }),
        phoneText: tc('toasts.reportedShort'),
        dismissLabel,
      });
      onClose();
    } catch (error) {
      const status = isApiError(error) ? error.status : 0;
      const title =
        status === 404
          ? tc('errors.reportGone')
          : status === 403
            ? tc('errors.reportOwn')
            : tc('errors.reportFailed');
      notify.error({ id: 'reported', title, phoneText: title, dismissLabel });
      if (status === 404 || status === 403) onClose();
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      className="flex min-h-0 flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            {tc('reportTitle')}
          </h2>
          <p id={bodyId} className="text-body-sm text-fg-secondary">
            {tc('reportBody', { name: ownerName })}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="x" size={20} />
        </button>
      </div>

      <fieldset
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError || undefined}
        className="flex flex-col gap-2"
      >
        <legend className="mb-2 text-body-md font-medium text-fg">{t('question')}</legend>
        {COLLECTION_REPORT_REASONS.map((value) => (
          <RadioCard
            key={value}
            name="collection-report-reason"
            value={value}
            size="sm"
            radioSide="start"
            checked={reason === value}
            onChange={() => {
              setReason(value);
              setHasError(false);
            }}
            title={t(`reasons.${REASON_LABEL[value]}`)}
          />
        ))}
        {hasError ? <FieldMessage id={errorId}>{t('reasonRequired')}</FieldMessage> : null}
      </fieldset>

      {/* Phones keep the sheet short, as on a post: the box shows there only for Something else. */}
      <div
        className={reason === 'other' ? 'flex flex-col gap-2' : 'flex flex-col gap-2 max-md:hidden'}
      >
        <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
          {t('details')}
        </label>
        <textarea
          id={detailsId}
          rows={3}
          maxLength={NOTE_MAX}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          placeholder={tc('reportDetailsPlaceholder')}
          className="resize-none rounded-lg border border-line bg-surface px-3 py-2.5 text-body-sm text-fg placeholder:text-fg-tertiary focus:border-focus focus:shadow-focus focus:outline-none"
        />
      </div>

      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          className="h-12 max-md:hidden md:h-10"
          onClick={onClose}
          disabled={report.isPending}
        >
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          className="h-12 md:h-10"
          isLoading={report.isPending}
          loadingLabel={t('send')}
        >
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}

type CollectionReportDialogProps = {
  /** The collection being reported; null keeps the popup closed. */
  collection: ApiCollection | null;
  ownerName: string;
  onClose: () => void;
};

/**
 * Report collection: the post report's popup (a sheet on phones) for someone else's
 * collection. Why, and optional details. The owner never learns who reported it, and a
 * moderator reviews each report.
 */
export function CollectionReportDialog({
  collection,
  ownerName,
  onClose,
}: CollectionReportDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  // The form stays while the popup closes.
  const [last, setLast] = useState(collection);
  if (collection && collection !== last) setLast(collection);
  const shown = collection ?? last;
  return (
    <Dialog
      open={collection !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onClose}
      isSheetOnPhone
      className="md:max-h-[calc(100dvh-48px)] md:w-[520px]"
    >
      {shown ? (
        <ReportForm
          key={shown.id}
          collection={shown}
          ownerName={ownerName}
          titleId={titleId}
          bodyId={bodyId}
          onClose={onClose}
        />
      ) : (
        <h2 id={titleId} className="sr-only" />
      )}
    </Dialog>
  );
}
