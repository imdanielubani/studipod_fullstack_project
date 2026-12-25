'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import type { CandidateCancelReason } from '../api/contract';
import { longWeekday, personOf, type TimeSlot, type UpcomingSession } from '../lib/sample-sessions';
import { lateCancellation, showDates } from '../lib/session-dates';
import { useBookingRules, useSessionsStore, type CancelDetails } from '../lib/sessions-store';
import { ChoiceChips } from './choice-chips';
import { FreeTimesSync } from './free-times-sync';

/** Keeps showing the last session while a popup animates closed. */
function useShown<T>(value: T | null): T | null {
  const [shown, setShown] = useState(value);
  if (value && value !== shown) setShown(value);
  return shown;
}

const REASONS: readonly CandidateCancelReason[] = ['cameUp', 'unwell', 'work', 'other'];

/** The most a cancellation message can say. */
const CANCEL_MESSAGE_MAX = 500;

type DialogProps = {
  session: UpcomingSession | null;
  onCancel: () => void;
  onClosed?: () => void;
};

/** Design "Cancel session?": the late-cancellation note, a reason, a message and Reschedule instead. */
export function CancelSessionDialog({
  session,
  onCancel,
  onConfirm,
  onRescheduleInstead,
  onClosed,
}: DialogProps & {
  onConfirm: (session: UpcomingSession, details: CancelDetails) => void;
  onRescheduleInstead: (session: UpcomingSession) => void;
}) {
  const t = useTranslations('Sessions.cancelDialog');
  const td = useTranslations('Sessions.detail');
  const titleId = useId();
  const reasonId = useId();
  const messageId = useId();
  const shown = useShown(session);
  const rules = useBookingRules();
  const today = useSessionsStore((state) => state.today);
  const [reason, setReason] = useState<CandidateCancelReason>('cameUp');
  const [message, setMessage] = useState('');
  const [answersFor, setAnswersFor] = useState(session);
  // Each session opened starts with a fresh reason and message.
  if (session && session !== answersFor) {
    setAnswersFor(session);
    setReason('cameUp');
    setMessage('');
  }

  const partner = shown ? personOf(shown.partnerId) : null;
  const times = shown
    ? { date: showDates(shown.date), start: formatClock(shown.start), end: formatClock(shown.end) }
    : null;
  const late = shown ? lateCancellation(shown, today, rules.lateCancellationHours) : null;

  return (
    <Dialog
      open={session !== null}
      isAlert
      labelledBy={titleId}
      onDismiss={onCancel}
      onClosed={onClosed}
      className="md:w-[480px]"
    >
      {shown && partner && times ? (
        <>
          <div className="flex flex-col gap-3">
            <span
              aria-hidden
              className="grid size-10 place-items-center rounded-full bg-danger-bg text-icon-danger"
            >
              <ShellIcon name="x" size={20} />
            </span>
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {t('title', { title: shown.title, name: partner.name })}
            </h2>
            <p className="text-body-md text-fg-secondary">
              {shown.isToday ? td('whenToday', times) : td('whenOther', times)}
            </p>
          </div>
          <p
            className={cn(
              'flex gap-2 rounded-md px-3 py-2.5 text-body-sm',
              late?.isLate ? 'bg-warning-bg text-warning-fg' : 'bg-info-bg text-info-fg',
            )}
          >
            <ShellIcon
              name={late?.isLate ? 'alert' : 'info'}
              size={16}
              className="mt-0.5 shrink-0"
            />
            {late?.isLate
              ? t('late', { hours: rules.lateCancellationHours })
              : t('notLate', {
                  time: formatClock(late?.from ?? shown.start),
                  hours: rules.lateCancellationHours,
                })}
          </p>
          <div className="flex flex-col gap-2">
            <p id={reasonId} className="text-body-md font-medium text-fg">
              {t('reasonLabel', { firstName: partner.firstName })}
            </p>
            <ChoiceChips
              labelledBy={reasonId}
              value={reason}
              onChange={setReason}
              options={REASONS.map((value) => ({ value, label: t(`reasons.${value}`) }))}
            />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <label htmlFor={messageId} className="text-body-md font-medium text-fg">
                {t('messageLabel', { firstName: partner.firstName })}
              </label>
              <span className="text-caption text-fg-tertiary">{t('optional')}</span>
            </div>
            <textarea
              id={messageId}
              rows={3}
              value={message}
              maxLength={CANCEL_MESSAGE_MAX}
              onChange={(event) => setMessage(event.target.value)}
              className={TEXTAREA}
            />
          </div>
          <button
            type="button"
            onClick={() => onRescheduleInstead(shown)}
            className="-my-1 cursor-pointer self-start rounded-sm py-1 text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('rescheduleInstead')}
          </button>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              onClick={onCancel}
              data-autofocus
              className="max-md:h-12"
            >
              {t('keep')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => {
                const text = message.trim();
                onConfirm(shown, { reason, ...(text ? { message: text } : {}) });
              }}
              className="max-md:h-12"
            >
              {t('confirm')}
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}

/** Design "Suggest a new time": free times you share, an optional message and a note. */
export function RescheduleDialog({
  session,
  onCancel,
  onConfirm,
  onClosed,
}: DialogProps & { onConfirm: (session: UpcomingSession, slot: TimeSlot) => void }) {
  const t = useTranslations('Sessions.rescheduleDialog');
  const titleId = useId();
  const slotsId = useId();
  const messageId = useId();
  const shown = useShown(session);
  const freeTimes = useSessionsStore((state) => state.freeTimes);
  const [picked, setSlotId] = useState<string>(freeTimes[0]?.id ?? '');
  // Free times from the API arrive after the popup opens: until one is picked, the first.
  const slotId = freeTimes.some((entry) => entry.id === picked) ? picked : (freeTimes[0]?.id ?? '');
  const partner = shown ? personOf(shown.partnerId) : null;
  const slot = freeTimes.find((entry) => entry.id === slotId);

  return (
    <Dialog
      open={session !== null}
      labelledBy={titleId}
      onDismiss={onCancel}
      onClosed={onClosed}
      className="md:w-[480px]"
    >
      {shown && partner ? (
        <>
          <FreeTimesSync partnerIds={[shown.partnerId]} minutes={shown.minutes} />
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={titleId} className="text-h3 font-semibold text-fg">
                {t('title')}
              </h2>
              <p className="text-body-sm text-fg-secondary">
                {t('subtitle', {
                  title: shown.title,
                  name: partner.name,
                  date: showDates(shown.date),
                  start: formatClock(shown.start),
                })}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p id={slotsId} className="text-body-md font-medium text-fg">
              {t('freeTimes')}
            </p>
            <ChoiceChips
              labelledBy={slotsId}
              value={slotId}
              onChange={setSlotId}
              options={freeTimes.map((entry) => ({
                value: entry.id,
                label: t('slot', { date: showDates(entry.date), start: formatClock(entry.start) }),
              }))}
            />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <label htmlFor={messageId} className="text-body-md font-medium text-fg">
                {t('messageLabel', { firstName: partner.firstName })}
              </label>
              <span className="text-caption text-fg-tertiary">{t('optional')}</span>
            </div>
            <textarea
              id={messageId}
              rows={3}
              className={TEXTAREA}
              defaultValue={t('messagePlaceholder', { firstName: partner.firstName })}
            />
          </div>
          <p className="flex gap-2 rounded-md bg-subtle px-3 py-2 text-caption text-fg-secondary">
            <ShellIcon name="info" size={14} className="mt-0.5 shrink-0" />
            {t('note', { oldDay: longWeekday(shown.weekday), firstName: partner.firstName })}
          </p>
          <DialogActions>
            <Button variant="secondary" size="md" onClick={onCancel} className="max-md:h-12">
              {t('cancel')}
            </Button>
            <Button
              size="md"
              data-autofocus
              disabled={!slot}
              onClick={() => slot && onConfirm(shown, slot)}
              className="max-md:h-12"
            >
              {t('send')}
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}

/** Design "Mark as no-show?": what happens, and when it's allowed. */
export function NoShowDialog({
  session,
  onCancel,
  onConfirm,
  onClosed,
}: DialogProps & { onConfirm: (session: UpcomingSession) => void }) {
  const t = useTranslations('Sessions.noShow');
  const titleId = useId();
  const bodyId = useId();
  const shown = useShown(session);
  const partner = shown ? personOf(shown.partnerId) : null;

  return (
    <Dialog
      open={session !== null}
      isAlert
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      onClosed={onClosed}
    >
      {shown && partner ? (
        <>
          <div className="flex flex-col gap-2">
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {t('dialogTitle', { name: partner.name })}
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {t('dialogBody', { firstName: partner.firstName })}
            </p>
            <p className={cn('text-caption text-fg-tertiary')}>{t('dialogNote')}</p>
          </div>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              onClick={onCancel}
              data-autofocus
              className="max-md:h-12"
            >
              {t('keepWaiting')}
            </Button>
            <Button size="md" onClick={() => onConfirm(shown)} className="max-md:h-12">
              {t('mark')}
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}
