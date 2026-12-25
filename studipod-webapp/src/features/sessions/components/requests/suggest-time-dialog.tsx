'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, type IncomingRequest, type TimeSlot } from '../../lib/sample-sessions';
import { useSessionsStore } from '../../lib/sessions-store';
import { FreeTimesSync } from '../free-times-sync';
import { InfoNote, useShown } from './request-dialogs';
import { showDates } from '../../lib/session-dates';

type SuggestTimeDialogProps = {
  request: IncomingRequest | null;
  onCancel: () => void;
  onSend: (request: IncomingRequest, slot: TimeSlot, message: string) => void;
  onClosed?: () => void;
};

/**
 * Suggest another time (design "suggest another time (popup)"): the times you're both free
 * as chips (a radio group, the first chosen), an optional message, and a note that the
 * request stays open. A 480px popup on tablet and desktop, a bottom sheet on phones.
 */
export function SuggestTimeDialog({ request, onCancel, onSend, onClosed }: SuggestTimeDialogProps) {
  const titleId = useId();
  const shown = useShown(request);
  return (
    <Dialog
      open={request !== null}
      isSheetOnPhone
      labelledBy={titleId}
      onDismiss={onCancel}
      onClosed={onClosed}
      className="md:max-h-[calc(100dvh-48px)] md:w-[480px]"
    >
      {shown ? (
        <SuggestForm
          key={shown.id}
          request={shown}
          titleId={titleId}
          onCancel={onCancel}
          onSend={onSend}
        />
      ) : null}
    </Dialog>
  );
}

type SuggestFormProps = Omit<SuggestTimeDialogProps, 'request' | 'onClosed'> & {
  request: IncomingRequest;
  titleId: string;
};

function SuggestForm({ request, titleId, onCancel, onSend }: SuggestFormProps) {
  const t = useTranslations('Sessions.requests.suggest');
  const partner = personOf(request.partnerId);
  const slotsLabelId = useId();
  const messageId = useId();
  const freeTimes = useSessionsStore((state) => state.freeTimes);
  const [picked, setSlotId] = useState(freeTimes[0]?.id ?? '');
  // Free times from the API arrive after the popup opens: until one is picked, the first.
  const slotId = freeTimes.some((entry) => entry.id === picked) ? picked : (freeTimes[0]?.id ?? '');
  const [message, setMessage] = useState(() =>
    t('messageDefault', {
      firstName: partner.firstName,
      date: showDates(request.date),
      start: formatClock(request.start),
    }),
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const slot = freeTimes.find((entry) => entry.id === slotId);
        if (slot) onSend(request, slot, message.trim());
      }}
    >
      <FreeTimesSync partnerIds={[request.partnerId]} minutes={request.minutes} />
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            {t('title')}
          </h2>
          <p className="text-body-sm text-fg-secondary">
            {t('subtitle', {
              subject: request.subject,
              name: partner.name,
              date: showDates(request.date),
              start: formatClock(request.start),
            })}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t('close')}
          className="-m-1 hidden size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:grid"
        >
          <ShellIcon name="x" size={20} />
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <p id={slotsLabelId} className="text-body-md font-medium text-fg">
          {t('freeTimes')}
        </p>
        <div
          role="radiogroup"
          aria-labelledby={slotsLabelId}
          className="flex enter-stagger flex-wrap gap-2"
          onKeyDown={(event) => {
            const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
            if (!keys.includes(event.key)) return;
            event.preventDefault();
            const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
            const index = freeTimes.findIndex((entry) => entry.id === slotId);
            const count = freeTimes.length;
            const next = freeTimes[(index + step + count) % count];
            if (!next) return;
            setSlotId(next.id);
            event.currentTarget.querySelector<HTMLElement>(`[data-slot="${next.id}"]`)?.focus();
          }}
        >
          {freeTimes.map((slot) => {
            const isChosen = slot.id === slotId;
            return (
              <button
                key={slot.id}
                type="button"
                role="radio"
                aria-checked={isChosen}
                tabIndex={isChosen ? 0 : -1}
                data-slot={slot.id}
                onClick={() => setSlotId(slot.id)}
                className={cn(
                  'inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-body-md font-medium md:h-9',
                  'transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97]',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                  isChosen
                    ? 'border-focus bg-brand-soft text-fg'
                    : 'border-line-strong bg-surface text-fg-secondary hover:bg-subtle',
                )}
              >
                {isChosen ? (
                  <ShellIcon name="check" size={14} className="animate-pop text-link" />
                ) : null}
                {t('slot', { date: showDates(slot.date), start: formatClock(slot.start) })}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={messageId} className="text-body-md font-medium text-fg">
            {t('messageLabel')}
          </label>
          <span className="text-caption text-fg-tertiary">{t('optional')}</span>
        </div>
        <textarea
          id={messageId}
          rows={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className={TEXTAREA}
        />
      </div>

      <InfoNote>{t('note', { firstName: partner.firstName })}</InfoNote>

      <DialogActions>
        <Button variant="secondary" size="md" onClick={onCancel} className="max-md:h-12">
          {t('cancel')}
        </Button>
        <Button type="submit" size="md" className="max-md:h-12">
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}
