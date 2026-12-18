'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { RadioCard } from '@/components/ui/radio-card';
import { cn } from '@/lib/utilities/cn';

import type { FeedReportReason } from '../../api';
import { useFeedStore } from '../../lib/feed-store';
import { syncFeed, syncPersonReport } from '../../lib/feed-sync';
import type { FeedTarget } from '../../lib/feed-ui-store';
import { findFeedPerson } from '../../lib/sample-feed';
import { closeOverlay, useOverlaySnapshot } from '../post/overlay-return';
import { commentKey, targetPersonId } from '../post/post-lookup';
import { useSafetyToasts } from './use-safety-toasts';

export type ReportReason =
  | 'patient'
  | 'liveExam'
  | 'sharingPatient'
  | 'sharingLiveExam'
  | 'impersonation'
  | 'harassment'
  | 'spam'
  | 'falseInfo'
  | 'other';

/** The reasons each report offers, in the design's order. */
export const REPORT_REASONS: Readonly<Record<FeedTarget['type'], readonly ReportReason[]>> = {
  post: ['patient', 'liveExam', 'harassment', 'spam', 'falseInfo', 'other'],
  reel: ['patient', 'liveExam', 'harassment', 'spam', 'falseInfo', 'other'],
  comment: ['sharingPatient', 'sharingLiveExam', 'harassment', 'spam', 'other'],
  profile: ['impersonation', 'sharingPatient', 'sharingLiveExam', 'harassment', 'spam', 'other'],
};

/** The reason as the Feed API knows it (comments can't be reported as false information). */
export function apiReason(target: FeedTarget, reason: ReportReason): FeedReportReason {
  const mapped: FeedReportReason =
    reason === 'sharingPatient'
      ? 'patient'
      : reason === 'sharingLiveExam'
        ? 'liveExam'
        : reason === 'impersonation'
          ? 'other'
          : reason;
  return target.type === 'comment' && mapped === 'falseInfo' ? 'other' : mapped;
}

/** With the API: sends the report (posts, reels and comments to admin Feed, people to Moderation). */
export function sendReport(target: FeedTarget, reason: ReportReason, details: string): void {
  const note = details.trim() || undefined;
  if (target.type === 'profile') {
    syncPersonReport(target.id, apiReason(target, reason), note, false);
    return;
  }
  syncFeed((api) =>
    api.report({
      type: target.type === 'comment' ? 'comment' : 'post',
      id: target.id,
      reason: apiReason(target, reason),
      ...(note && target.type !== 'comment' ? { note } : {}),
    }),
  );
}

/** What a sent report records: the post, reel or comment, or the person. */
export function reportKey(target: FeedTarget): string {
  return target.type === 'comment' ? commentKey(target.parentId, target.id) : target.id;
}

type FormProps = { target: FeedTarget; titleId: string; bodyId: string };

function useReportCopy(target: FeedTarget, name: string) {
  const t = useTranslations('Feed.Report');
  switch (target.type) {
    case 'profile':
      return {
        title: t('titleProfile', { name }),
        body: t('bodyProfile', { name }),
        phoneBody: t('bodyProfilePhone', { name }),
      };
    case 'comment':
      return { title: t('titleComment'), body: t('bodyComment') };
    case 'reel':
      return { title: t('titleReel'), body: t('bodyReel') };
    case 'post':
      return { title: t('titlePost'), body: t('bodyPost', { name }) };
  }
}

function ReportForm({ target, titleId, bodyId }: FormProps) {
  const t = useTranslations('Feed.Report');
  const toasts = useSafetyToasts();
  const errorId = useId();
  const detailsId = useId();
  const myPosts = useFeedStore((state) => state.myPosts);
  const added = useFeedStore((state) => state.addedComments);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const isProfile = target.type === 'profile';
  const [hasError, setHasError] = useState(false);
  const person = findFeedPerson(targetPersonId(target, myPosts, added) ?? '');
  const name = person?.name ?? '';
  const copy = useReportCopy(target, name);
  const hasDetails = target.type === 'post' || target.type === 'reel';
  // Reels report without a block option (design "Report reel").
  const canBlock = target.type === 'post' && !!person && person.relationship !== 'you';

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!reason) {
      setHasError(true);
      return;
    }
    const store = useFeedStore.getState();
    if (target.type === 'profile') store.reportPerson(target.id);
    else store.reportPost(reportKey(target));
    sendReport(target, reason, hasDetails ? details : '');
    const isBlocking = canBlock && alsoBlock && !!person;
    if (isBlocking) store.block(person.id);
    toasts.reported(target, person, isBlocking);
    closeOverlay({ isFinal: isBlocking });
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex min-h-0 flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className={cn('flex flex-col gap-1', isProfile && 'md:gap-1.5')}>
          <h2
            id={titleId}
            className={cn('text-h3 font-semibold text-fg', isProfile && 'max-md:text-h4')}
          >
            {copy.title}
          </h2>
          <p
            id={bodyId}
            className={cn('text-body-sm text-fg-secondary', isProfile && 'md:text-body-md')}
          >
            {'phoneBody' in copy ? <span className="md:hidden">{copy.phoneBody}</span> : null}
            <span className={cn('phoneBody' in copy && 'max-md:hidden')}>{copy.body}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => closeOverlay()}
          aria-label={t('close')}
          // A profile report on phones closes by swiping or tapping outside (design).
          className={cn(
            '-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none',
            isProfile && 'max-md:hidden',
          )}
        >
          <ShellIcon name="x" size={20} />
        </button>
      </div>

      <fieldset
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError || undefined}
        className={cn('flex flex-col gap-2', isProfile && 'md:gap-4')}
      >
        {/* A profile report asks with its rows alone (design "Report profile"). */}
        <legend className={cn('mb-2 text-body-md font-medium text-fg', isProfile && 'sr-only')}>
          {t('question')}
        </legend>
        {REPORT_REASONS[target.type].map((value) => (
          <RadioCard
            key={value}
            name="report-reason"
            value={value}
            size="sm"
            radioSide="start"
            className={isProfile ? 'rounded-[10px] py-[11px] md:py-2.5' : undefined}
            checked={reason === value}
            onChange={() => {
              setReason(value);
              setHasError(false);
            }}
            title={
              isProfile ? (
                <span className="text-body-md font-normal">{t(`reasons.${value}`)}</span>
              ) : (
                t(`reasons.${value}`)
              )
            }
          />
        ))}
        {hasError ? <FieldMessage id={errorId}>{t('reasonRequired')}</FieldMessage> : null}
      </fieldset>

      {hasDetails ? (
        // Phones keep the sheet short (design): the box shows there only for Something else.
        <div className={cn('flex flex-col gap-2', reason !== 'other' && 'max-md:hidden')}>
          <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
            {t('details')}
          </label>
          <textarea
            id={detailsId}
            rows={3}
            maxLength={1000}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder={t('detailsPlaceholder')}
            className="resize-none rounded-lg border border-line bg-surface px-3 py-2.5 text-body-sm text-fg placeholder:text-fg-tertiary focus:border-focus focus:shadow-focus focus:outline-none"
          />
        </div>
      ) : null}

      {canBlock ? (
        <Checkbox
          label={t('alsoBlock', { name })}
          labelClassName="text-body-md text-fg"
          checked={alsoBlock}
          onChange={(event) => setAlsoBlock(event.target.checked)}
        />
      ) : null}

      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          // Phones close the sheet by swiping or tapping outside it (design).
          className="h-12 max-md:hidden md:h-10"
          onClick={() => closeOverlay()}
        >
          {t('cancel')}
        </Button>
        <Button type="submit" size="md" className="h-12 md:h-10">
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}

/**
 * Report (design "Report post", "Report reel", "Report comment" and "Report profile"; a
 * sheet on phones): why, optional details and "Also block" for posts and reels. Reports are
 * anonymous: the person is never told who reported them, and a moderator reviews each one.
 */
export function ReportOverlay() {
  const titleId = useId();
  const bodyId = useId();
  const { overlay, shown } = useOverlaySnapshot('report');
  const key = shown ? `${shown.target.type}:${shown.target.id}` : 'none';
  return (
    <Dialog
      open={!!overlay}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={() => closeOverlay()}
      isSheetOnPhone
      className={cn(
        'md:max-h-[calc(100dvh-48px)]',
        shown?.target.type === 'profile' ? 'md:w-[480px]' : 'md:w-[520px]',
      )}
    >
      {shown ? (
        <ReportForm key={key} target={shown.target} titleId={titleId} bodyId={bodyId} />
      ) : (
        <h2 id={titleId} className="sr-only" />
      )}
    </Dialog>
  );
}
