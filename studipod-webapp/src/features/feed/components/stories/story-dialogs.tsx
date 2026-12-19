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

import { agoText } from '../../api/adapt';
import type { FeedReportReason } from '../../api/contract';
import { useReportStory, useStoryViewers } from '../../hooks/use-story-queries';
import { FeedAvatar } from '../feed-avatar';

const CLOSE_BUTTON =
  '-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none';

/** The reasons a story can be reported for: a post's. */
export const STORY_REPORT_REASONS = [
  'patient',
  'liveExam',
  'harassment',
  'spam',
  'falseInfo',
  'other',
] as const satisfies readonly FeedReportReason[];

const NOTE_MAX = 1000;

/** "Seen by": who opened your story, newest first. Only you see it. */
export function StoryViewersDialog({
  storyId,
  onClose,
}: {
  storyId: string | null;
  onClose: () => void;
}) {
  const t = useTranslations('Feed.Stories.viewers');
  const titleId = useId();
  const bodyId = useId();
  const viewers = useStoryViewers(storyId);
  const items = viewers.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <Dialog
      open={storyId !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onClose}
      isSheetOnPhone
      className="md:max-h-[calc(100dvh-48px)] md:w-[440px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            {t('title')}
          </h2>
          <p id={bodyId} className="text-body-sm text-fg-secondary">
            {t('body')}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('close')} className={CLOSE_BUTTON}>
          <ShellIcon name="x" size={20} />
        </button>
      </div>
      {viewers.isPending && storyId !== null ? (
        <ul aria-hidden className="flex flex-col gap-3">
          {[0, 1, 2].map((key) => (
            <li key={key} className="flex items-center gap-3">
              <span className="size-10 animate-shimmer rounded-full bg-subtle" />
              <span className="h-3 w-32 animate-shimmer rounded bg-subtle" />
            </li>
          ))}
        </ul>
      ) : null}
      {viewers.isError ? (
        <p role="alert" className="flex items-center gap-2 text-body-sm text-fg-secondary">
          {t('error')}
          <button
            type="button"
            onClick={() => void viewers.refetch()}
            className="cursor-pointer rounded font-medium text-action-primary hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('tryAgain')}
          </button>
        </p>
      ) : null}
      {viewers.isSuccess && items.length === 0 ? (
        <p className="text-body-sm text-fg-tertiary">{t('empty')}</p>
      ) : null}
      {items.length > 0 ? (
        <ul className="-mx-1 flex max-h-[50dvh] flex-col gap-1 overflow-y-auto px-1">
          {items.map(({ person, viewedAt }) => (
            <li
              key={person.id}
              className="flex items-center gap-3 py-1.5 motion-safe:animate-enter"
            >
              <FeedAvatar person={person} size={40} />
              <span className="min-w-0 flex-1 truncate text-body-md font-medium text-fg">
                {person.name}
              </span>
              <span className="shrink-0 text-caption text-fg-tertiary">{agoText(viewedAt)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {viewers.hasNextPage ? (
        <Button
          variant="secondary"
          size="md"
          onClick={() => void viewers.fetchNextPage()}
          isLoading={viewers.isFetchingNextPage}
          loadingLabel={t('more')}
        >
          {t('more')}
        </Button>
      ) : null}
    </Dialog>
  );
}

/** "Delete this story?": a popup, a sheet on phones. */
export function DeleteStoryDialog({
  isOpen,
  isDeleting,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations('Feed.Stories.deleteDialog');
  const titleId = useId();
  const bodyId = useId();
  return (
    <Dialog
      open={isOpen}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isDeleting ? undefined : onCancel}
      isSheetOnPhone
      isAlert
    >
      <h2 id={titleId} className="text-h4 font-semibold text-fg md:text-h3">
        {t('title')}
      </h2>
      <p id={bodyId} className="-mt-2 text-body-md text-fg-secondary">
        {t('body')}
      </p>
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={isDeleting}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button
          variant="danger"
          size="md"
          onClick={onConfirm}
          isLoading={isDeleting}
          loadingLabel={t('confirm')}
          className="max-md:h-12"
        >
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

type ReportFormProps = {
  storyId: string;
  ownerName: string;
  titleId: string;
  bodyId: string;
  onClose: () => void;
};

function ReportForm({ storyId, ownerName, titleId, bodyId, onClose }: ReportFormProps) {
  const t = useTranslations('Feed.Report');
  const ts = useTranslations('Feed.Stories');
  const toastCopy = useTranslations('Feed.Toasts');
  const report = useReportStory();
  const errorId = useId();
  const detailsId = useId();
  const [reason, setReason] = useState<FeedReportReason | null>(null);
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
      await report.mutateAsync({ storyId, report: { reason, ...(note ? { note } : {}) } });
      notify.success({
        id: 'reported',
        title: toastCopy('reportedTitle'),
        description: ts('toasts.reported', { name: ownerName }),
        phoneText: ts('toasts.reportedShort'),
        dismissLabel,
      });
      onClose();
    } catch (error) {
      const status = isApiError(error) ? error.status : 0;
      const title =
        status === 404
          ? ts('toasts.reportGone')
          : status === 403
            ? ts('toasts.reportOwn')
            : ts('toasts.reportFailed');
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
            {ts('report.title')}
          </h2>
          <p id={bodyId} className="text-body-sm text-fg-secondary">
            {ts('report.body', { name: ownerName })}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('close')} className={CLOSE_BUTTON}>
          <ShellIcon name="x" size={20} />
        </button>
      </div>
      <fieldset
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError || undefined}
        className="flex flex-col gap-2"
      >
        <legend className="mb-2 text-body-md font-medium text-fg">{t('question')}</legend>
        {STORY_REPORT_REASONS.map((value) => (
          <RadioCard
            key={value}
            name="story-report-reason"
            value={value}
            size="sm"
            radioSide="start"
            checked={reason === value}
            onChange={() => {
              setReason(value);
              setHasError(false);
            }}
            title={t(`reasons.${value}`)}
          />
        ))}
        {hasError ? <FieldMessage id={errorId}>{t('reasonRequired')}</FieldMessage> : null}
      </fieldset>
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
          placeholder={ts('report.detailsPlaceholder')}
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

/** Report a partner's story: why, and optional details. They never learn who reported it. */
export function StoryReportDialog({
  storyId,
  ownerName,
  onClose,
}: {
  storyId: string | null;
  ownerName: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const [last, setLast] = useState(storyId);
  if (storyId && storyId !== last) setLast(storyId);
  const shown = storyId ?? last;
  return (
    <Dialog
      open={storyId !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onClose}
      isSheetOnPhone
      className="md:max-h-[calc(100dvh-48px)] md:w-[520px]"
    >
      {shown ? (
        <ReportForm
          key={shown}
          storyId={shown}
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
