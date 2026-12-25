'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { formatClock } from '@/lib/utilities/clock';

import { DISPUTE_WINDOW_DAYS } from '../../api/contract';
import { personOf, type PastSession } from '../../lib/sample-sessions';
import { showDates } from '../../lib/session-dates';

/** The most a dispute message can say. */
export const DISPUTE_MESSAGE_MAX = 1000;

/**
 * "Dispute this no-show?": who marked it, an optional message to StudiPod, and Send dispute.
 * Keeps the last session shown while it animates closed.
 */
export function DisputeDialog({
  session,
  onCancel,
  onConfirm,
}: {
  session: PastSession | null;
  onCancel: () => void;
  onConfirm: (session: PastSession, message: string) => void;
}) {
  const t = useTranslations('Sessions.history.dispute');
  const titleId = useId();
  const bodyId = useId();
  const messageId = useId();
  const [shown, setShown] = useState(session);
  const [message, setMessage] = useState('');
  if (session && session !== shown) {
    setShown(session);
    setMessage('');
  }
  const partner = shown ? personOf(shown.partnerId) : null;

  return (
    <Dialog
      open={session !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      className="md:w-[480px]"
    >
      {shown && partner ? (
        <>
          <div className="flex flex-col gap-3">
            <span
              aria-hidden
              className="grid size-10 place-items-center rounded-full bg-brand-soft text-icon-brand"
            >
              <ShellIcon name="alert" size={20} />
            </span>
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {t('dialogTitle')}
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {t('dialogBody', {
                name: partner.name,
                subject: shown.subject,
                date: showDates(shown.date),
                start: formatClock(shown.start),
              })}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <label htmlFor={messageId} className="text-body-md font-medium text-fg">
                {t('messageLabel')}
              </label>
              <span className="text-caption text-fg-tertiary">{t('optional')}</span>
            </div>
            <textarea
              id={messageId}
              rows={4}
              value={message}
              maxLength={DISPUTE_MESSAGE_MAX}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={t('messagePlaceholder')}
              className={TEXTAREA}
            />
          </div>
          <p className="text-caption text-fg-tertiary">
            {t('note', { days: DISPUTE_WINDOW_DAYS })}
          </p>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              onClick={onCancel}
              data-autofocus
              className="max-md:h-12"
            >
              {t('cancel')}
            </Button>
            <Button
              size="md"
              onClick={() => onConfirm(shown, message.trim())}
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
