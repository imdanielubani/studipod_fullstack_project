'use client';

import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { ApiSession } from '../api/contract';
import { sessionsApi, sessionsKeys, useSessionQuery } from '../hooks/use-sessions';
import { personOf, type Person } from '../lib/sample-sessions';
import { partnerOf, toPerson } from '../lib/session-mapper';
import { useBookingRules } from '../lib/sessions-store';

/** In the sample, the partner accepts after a few seconds. */
export const SAMPLE_ACCEPT_AFTER_MS = 6_000;
const TICK_MS = 1_000;
/** How often a live invitation checks whether the partner has answered. */
const LIVE_POLL_MS = 3_000;

const PARTNER_ID = 'tom';
const SUBJECT = 'Pharmacology';
const EXAM = 'Final FRCA';
const MINUTES = 60;

type Stage = 'waiting' | 'accepted' | 'expired';

function formatLeft(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Counts down to `endsAt` (a time in ms) every second while `isRunning`. */
function useCountdown(endsAt: number, isRunning: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isRunning) return undefined;
    const tick = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(tick);
  }, [isRunning, endsAt]);
  return Math.max(0, endsAt - now);
}

/**
 * Design "Practise now": an invitation to a partner who's online now. It waits with a
 * countdown, then shows Accepted with Join room, or Invite expired. With the API it follows
 * the instant session just sent (`session`); the sample invites Tom and he accepts.
 */
export function PractiseNowDialog({
  open,
  onClose,
  session = null,
}: {
  open: boolean;
  onClose: () => void;
  session?: ApiSession | null;
}) {
  return (
    <Dialog
      open={open}
      labelledBy="practise-now-title"
      onDismiss={onClose}
      className="md:w-[400px]"
    >
      {open && session ? <LivePractiseNow session={session} onClose={onClose} /> : null}
      {open && !session ? <SamplePractiseNow onClose={onClose} /> : null}
    </Dialog>
  );
}

function SamplePractiseNow({ onClose }: { onClose: () => void }) {
  const { practiseNowExpirySeconds } = useBookingRules();
  const total = practiseNowExpirySeconds * 1000;
  const [attempt, setAttempt] = useState(0);
  const [isAccepted, setIsAccepted] = useState(false);
  const [endsAt, setEndsAt] = useState(() => Date.now() + total);
  const left = useCountdown(endsAt, !isAccepted);
  const stage: Stage = isAccepted ? 'accepted' : left <= 0 ? 'expired' : 'waiting';

  useEffect(() => {
    const accept = window.setTimeout(() => setIsAccepted(true), SAMPLE_ACCEPT_AFTER_MS);
    return () => window.clearTimeout(accept);
  }, [attempt]);

  return (
    <PractiseNowBody
      partner={personOf(PARTNER_ID)}
      meta={{ exam: EXAM, subject: SUBJECT, minutes: MINUTES }}
      stage={stage}
      left={left}
      total={total}
      onClose={onClose}
      onRetry={() => {
        setEndsAt(Date.now() + total);
        setIsAccepted(false);
        setAttempt((count) => count + 1);
      }}
    />
  );
}

/** Follows the instant session until the partner accepts, it expires or you cancel it. */
function LivePractiseNow({ session, onClose }: { session: ApiSession; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { practiseNowExpirySeconds } = useBookingRules();
  const [isWaiting, setIsWaiting] = useState(true);
  const latest = useSessionQuery(session.id, isWaiting ? LIVE_POLL_MS : false).data ?? session;
  // No expiry means nothing left to wait for.
  const expiresAt = latest.expiresAt ? Date.parse(latest.expiresAt) : 0;
  const left = useCountdown(expiresAt, isWaiting);
  let stage: Stage = 'waiting';
  if (latest.status === 'confirmed') stage = 'accepted';
  else if (latest.status !== 'proposed' || left <= 0) stage = 'expired';
  if (isWaiting && stage !== 'waiting') setIsWaiting(false);

  const other = partnerOf(latest);
  const close = () => {
    void queryClient.invalidateQueries({ queryKey: sessionsKeys.all });
    onClose();
  };

  return (
    <PractiseNowBody
      partner={other ? toPerson(other) : personOf(PARTNER_ID)}
      meta={{ exam: latest.exam.name, subject: latest.subject, minutes: latest.minutes }}
      stage={stage}
      left={left}
      total={practiseNowExpirySeconds * 1000}
      onClose={close}
      onCancelInvite={async () => {
        // Withdrawing tells the partner straight away; the list refreshes either way.
        await (await sessionsApi()).withdraw(latest.id).catch(() => undefined);
      }}
      onRetry={close}
    />
  );
}

type BodyProps = {
  partner: Person;
  meta: { exam: string; subject: string; minutes: number };
  stage: Stage;
  /** Time left, in ms, and the whole wait. */
  left: number;
  total: number;
  onClose: () => void;
  onCancelInvite?: () => Promise<void>;
  onRetry: () => void;
};

function PractiseNowBody({
  partner,
  meta,
  stage,
  left,
  total,
  onClose,
  onCancelInvite,
  onRetry,
}: BodyProps) {
  const t = useTranslations('Sessions.practiseNow');
  const tt = useTranslations('Sessions.toasts');
  const statusId = useId();

  const cancelInvite = () => {
    void onCancelInvite?.();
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

  const retry = onRetry;
  const progress = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0;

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
          <Avatar
            initials={partner.initials}
            tone={partner.tone}
            photoUrl={partner.photoUrl}
            size={48}
            className="relative"
          />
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
            <p className="text-body-sm text-fg-secondary">{t('meta', meta)}</p>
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
