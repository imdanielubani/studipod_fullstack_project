'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { personOf, PRACTISE_NOW_EXPIRY_MS } from '../lib/sample-sessions';

/** In the sample, the partner accepts after a few seconds. */
export const SAMPLE_ACCEPT_AFTER_MS = 6_000;
const TICK_MS = 1_000;

const PARTNER_ID = 'tom';
const SUBJECT = 'Pharmacology';
const EXAM = 'Final FRCA';
const MINUTES = 60;

type Stage = 'waiting' | 'accepted' | 'expired';

function formatLeft(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Design "Practise now": an invitation to a partner who's online now. It waits with a
 * two-minute countdown, then shows Accepted with Join room, or Invite expired.
 */
export function PractiseNowDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      labelledBy="practise-now-title"
      onDismiss={onClose}
      className="md:w-[400px]"
    >
      {open ? <PractiseNowBody onClose={onClose} /> : null}
    </Dialog>
  );
}

function PractiseNowBody({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Sessions.practiseNow');
  const tt = useTranslations('Sessions.toasts');
  const statusId = useId();
  const partner = personOf(PARTNER_ID);
  const [attempt, setAttempt] = useState(0);
  const [stage, setStage] = useState<Stage>('waiting');
  const [left, setLeft] = useState(PRACTISE_NOW_EXPIRY_MS);

  useEffect(() => {
    if (stage !== 'waiting') return undefined;
    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      const remaining = PRACTISE_NOW_EXPIRY_MS - (Date.now() - startedAt);
      setLeft(remaining);
      if (remaining <= 0) setStage('expired');
    }, TICK_MS);
    const accept = window.setTimeout(() => setStage('accepted'), SAMPLE_ACCEPT_AFTER_MS);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(accept);
    };
  }, [stage, attempt]);

  const cancelInvite = () => {
    onClose();
    notify.info({
      id: 'practise-now',
      title: tt('inviteCancelledTitle'),
      description: tt('inviteCancelledBody', { name: partner.name }),
      dismissLabel: tt('dismiss'),
    });
  };

  const joinRoom = () => {
    onClose();
    notify.info({
      id: 'practise-now',
      title: t('roomSoonTitle'),
      description: t('roomSoonBody'),
      dismissLabel: tt('dismiss'),
    });
  };

  const retry = () => {
    setLeft(PRACTISE_NOW_EXPIRY_MS);
    setStage('waiting');
    setAttempt((count) => count + 1);
  };

  const progress = Math.max(0, left / PRACTISE_NOW_EXPIRY_MS);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 id="practise-now-title" className="text-h4 font-semibold text-fg">
          {t('dialogLabel')}
        </h2>
        <button
          type="button"
          onClick={stage === 'waiting' ? cancelInvite : onClose}
          aria-label={t('close')}
          className="-m-2 grid size-11 cursor-pointer place-items-center rounded-md text-icon hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:size-9"
        >
          <ShellIcon name="x" size={18} />
        </button>
      </div>

      <div
        key={stage}
        role="status"
        id={statusId}
        className="flex animate-enter flex-col items-center gap-3 text-center"
      >
        <span className="relative">
          {stage === 'waiting' ? (
            <span
              aria-hidden
              className="absolute inset-0 rounded-full bg-action-primary/25 motion-safe:animate-ping"
            />
          ) : null}
          <Avatar initials={partner.initials} tone="blue" size={48} className="relative" />
          {stage === 'accepted' ? (
            <span
              aria-hidden
              className="absolute -right-1 -bottom-1 grid size-5 animate-pop place-items-center rounded-full border-2 border-surface bg-success-fg text-white"
            >
              <ShellIcon name="check" size={12} />
            </span>
          ) : null}
        </span>
        {stage === 'waiting' ? (
          <>
            <p className="text-body-lg font-semibold text-fg">
              {t('waiting', { name: partner.name })}
            </p>
            <p className="text-body-sm text-fg-secondary">
              {t('meta', { exam: EXAM, subject: SUBJECT, minutes: MINUTES })}
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-bg px-2.5 py-0.5 text-caption font-medium text-warning-fg">
              <ShellIcon name="clock" size={14} />
              {t('expiresIn', { time: formatLeft(left) })}
            </span>
            <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <span
                className="block h-full origin-left rounded-full bg-action-primary transition-transform duration-1000 ease-linear motion-reduce:transition-none"
                style={{ transform: `scaleX(${progress})` }}
              />
            </span>
          </>
        ) : null}
        {stage === 'accepted' ? (
          <>
            <span className="rounded-full bg-success-bg px-2 py-0.5 text-caption font-medium text-success-fg">
              {t('accepted')}
            </span>
            <p className="text-body-lg font-semibold text-fg">
              {t('readyTitle', { name: partner.name })}
            </p>
            <p className="text-body-sm text-fg-secondary">{t('readyBody')}</p>
          </>
        ) : null}
        {stage === 'expired' ? (
          <>
            <p className="text-body-lg font-semibold text-fg">{t('expiredTitle')}</p>
            <p className="text-body-sm text-fg-secondary">
              {t('expiredBody', { firstName: partner.firstName })}
            </p>
          </>
        ) : null}
      </div>

      <div className={cn('flex flex-col gap-3 md:flex-row')}>
        {stage === 'waiting' ? (
          <Button
            variant="secondary"
            size="md"
            onClick={cancelInvite}
            className="h-12 w-full md:h-10"
          >
            {t('cancelInvite')}
          </Button>
        ) : null}
        {stage === 'accepted' ? (
          <Button size="md" onClick={joinRoom} data-autofocus className="h-12 w-full md:h-10">
            <ShellIcon name="video" size={18} />
            {t('joinRoom')}
          </Button>
        ) : null}
        {stage === 'expired' ? (
          <>
            <Button variant="secondary" size="md" onClick={onClose} className="h-12 flex-1 md:h-10">
              {t('close')}
            </Button>
            <Button size="md" onClick={retry} className="h-12 flex-1 md:h-10">
              {t('tryAgain')}
            </Button>
          </>
        ) : null}
      </div>
    </>
  );
}
