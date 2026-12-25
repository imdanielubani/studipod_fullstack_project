'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, type IncomingRequest, type UpcomingSession } from '../../lib/sample-sessions';
import { showDates } from '../../lib/session-dates';

/** Keeps the last item on screen while a popup plays its closing animation. */
export function useShown<T>(item: T | null): T | null {
  const [shown, setShown] = useState(item);
  if (item && item !== shown) setShown(item);
  return shown;
}

type ConfirmShellProps = {
  open: boolean;
  icon: ShellIconName;
  tone: 'brand' | 'danger';
  title: string;
  body: string;
  /** The grey note under the text; left out when there's nothing to add. */
  note?: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  onClosed?: () => void;
};

const ICON_TONES = {
  brand: 'bg-brand-soft text-icon-brand',
  danger: 'bg-danger-bg text-icon-danger',
} as const;

/**
 * The confirm popup shared by Accept, Decline and Withdraw: a round icon that pops in, the
 * question, what happens next and a grey note. Centred on tablet and desktop, a bottom sheet
 * on phones (as the mobile frames show). Cancel takes focus first, so Enter never confirms
 * by accident.
 */
function ConfirmShell({
  open,
  icon,
  tone,
  title,
  body,
  note,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  onClosed,
}: ConfirmShellProps) {
  const titleId = useId();
  const bodyId = useId();
  return (
    <Dialog
      open={open}
      isAlert
      isSheetOnPhone
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      onClosed={onClosed}
    >
      <div className="flex flex-col gap-2">
        <span
          aria-hidden
          className={cn(
            'mb-2 grid size-10 animate-pop place-items-center rounded-full',
            ICON_TONES[tone],
          )}
        >
          <ShellIcon name={icon} size={20} />
        </span>
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {title}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {body}
        </p>
      </div>
      {note ? <InfoNote>{note}</InfoNote> : null}
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          data-autofocus
          className="max-md:h-12"
        >
          {cancelLabel}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          size="md"
          onClick={onConfirm}
          className="max-md:h-12"
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Grey note with an info icon, under a popup's text. */
export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md bg-canvas px-3 py-2 text-caption text-fg-secondary">
      <ShellIcon name="info" size={14} className="mt-px text-icon-strong" />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

type RequestDialogProps = {
  request: IncomingRequest | null;
  onCancel: () => void;
  onConfirm: (request: IncomingRequest) => void;
  onClosed?: () => void;
};

/** Accept (design "accept (popup)"): the session, that both calendars get it, and why it fits. */
export function AcceptRequestDialog({
  request,
  onCancel,
  onConfirm,
  onClosed,
}: RequestDialogProps) {
  const t = useTranslations('Sessions.requests');
  const shown = useShown(request);
  if (!shown) return null;
  const partner = personOf(shown.partnerId);
  return (
    <ConfirmShell
      open={request !== null}
      icon="check"
      tone="brand"
      title={t('accept.title', { name: partner.name })}
      body={t('accept.body', {
        subject: shown.subject,
        date: showDates(shown.date),
        start: formatClock(shown.start),
        end: formatClock(shown.end),
        minutes: shown.minutes,
        exam: shown.exam,
        firstName: partner.firstName,
      })}
      note={shown.fit ? t('accept.note', { fit: shown.fit }) : undefined}
      cancelLabel={t('accept.cancel')}
      confirmLabel={t('accept.confirm')}
      onCancel={onCancel}
      onConfirm={() => onConfirm(shown)}
      onClosed={onClosed}
    />
  );
}

/** Decline (design "decline (popup)"): the partner is told, and it doesn't count against you. */
export function DeclineRequestDialog({
  request,
  onCancel,
  onConfirm,
  onClosed,
}: RequestDialogProps) {
  const t = useTranslations('Sessions.requests');
  const shown = useShown(request);
  if (!shown) return null;
  const partner = personOf(shown.partnerId);
  return (
    <ConfirmShell
      open={request !== null}
      icon="x"
      tone="danger"
      title={t('decline.title', { name: partner.name })}
      body={t('decline.body', {
        firstName: partner.firstName,
        date: showDates(shown.date),
        start: formatClock(shown.start),
      })}
      note={t('decline.note')}
      cancelLabel={t('decline.keep')}
      confirmLabel={t('decline.confirm')}
      onCancel={onCancel}
      onConfirm={() => onConfirm(shown)}
      onClosed={onClosed}
    />
  );
}

type WithdrawDialogProps = {
  session: UpcomingSession | null;
  onCancel: () => void;
  onConfirm: (session: UpcomingSession) => void;
  onClosed?: () => void;
};

/** Withdraw (design "withdraw (popup)"): a request you sent that hasn't been answered. */
export function WithdrawRequestDialog({
  session,
  onCancel,
  onConfirm,
  onClosed,
}: WithdrawDialogProps) {
  const t = useTranslations('Sessions.requests');
  const shown = useShown(session);
  if (!shown) return null;
  const partner = personOf(shown.partnerId);
  return (
    <ConfirmShell
      open={session !== null}
      icon="trash"
      tone="danger"
      title={t('withdraw.title', { name: partner.name })}
      body={t('withdraw.body', {
        subject: shown.subject,
        date: showDates(shown.date),
        start: formatClock(shown.start),
        end: formatClock(shown.end),
        firstName: partner.firstName,
      })}
      note={t('withdraw.note', { firstName: partner.firstName })}
      cancelLabel={t('withdraw.keep')}
      confirmLabel={t('withdraw.confirm')}
      onCancel={onCancel}
      onConfirm={() => onConfirm(shown)}
      onClosed={onClosed}
    />
  );
}
