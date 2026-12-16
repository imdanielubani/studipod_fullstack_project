'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Avatar } from '@/features/app-shell/components/avatar';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { isTouchScreen } from '@/lib/utilities/focus';

import { type HomePartner } from '../lib/home-view';
import { LINK } from './home-card';

/** Requests go out with a short note; long essays belong in Messages once connected. */
export const CONNECT_MESSAGE_MAX = 300;

type ConnectDialogProps = {
  partner: HomePartner | null;
  /** The longest note the admin dashboard allows (Matching › Configuration). */
  maxLength?: number;
  /** The request is on its way: Send waits so it can't go twice. */
  isSending?: boolean;
  onCancel: () => void;
  onSend: (partner: HomePartner, message: string) => void;
};

/**
 * Connect with a partner (design "connect with partner"): a 480px popup on tablet and
 * desktop, a centred card on phones. Shows who the request goes to, an optional message
 * already written for them, and what happens next. On a touch screen the popup opens with
 * focus on its title, not the message, so the keyboard only appears when they tap it.
 */
export function ConnectDialog({
  partner,
  maxLength = CONNECT_MESSAGE_MAX,
  isSending = false,
  onCancel,
  onSend,
}: ConnectDialogProps) {
  const titleId = useId();
  const noteId = useId();
  // Keep the last partner while the closing animation plays.
  const [shown, setShown] = useState(partner);
  if (partner && partner !== shown) setShown(partner);

  return (
    <Dialog
      open={partner !== null}
      labelledBy={titleId}
      describedBy={noteId}
      onDismiss={onCancel}
      className="md:w-[480px]"
    >
      {shown ? (
        <ConnectForm
          key={shown.id}
          partner={shown}
          titleId={titleId}
          noteId={noteId}
          maxLength={maxLength}
          isSending={isSending}
          onCancel={onCancel}
          onSend={onSend}
        />
      ) : null}
    </Dialog>
  );
}

type ConnectFormProps = {
  partner: HomePartner;
  titleId: string;
  noteId: string;
  maxLength: number;
  isSending: boolean;
  onCancel: () => void;
  onSend: (partner: HomePartner, message: string) => void;
};

function ConnectForm({
  partner,
  titleId,
  noteId,
  maxLength,
  isSending,
  onCancel,
  onSend,
}: ConnectFormProps) {
  const t = useTranslations('Home.connect');
  const messageId = useId();
  // Read once when the popup opens: a finger-first screen keeps the keyboard closed.
  const [isTouch] = useState(isTouchScreen);
  const [message, setMessage] = useState(() =>
    (partner.matchKind === 'category'
      ? t('defaultMessageRelated', {
          firstName: partner.firstName,
          exam: partner.examName,
          theirExam: partner.theirExamName,
        })
      : t('defaultMessage', { firstName: partner.firstName, exam: partner.examName })
    ).slice(0, maxLength),
  );

  return (
    <form
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSending) onSend(partner, message.trim());
      }}
    >
      <h2
        id={titleId}
        tabIndex={-1}
        data-autofocus={isTouch || undefined}
        className="text-h3 font-semibold text-fg outline-none"
      >
        {t('title', { name: partner.name })}
      </h2>

      <div className="flex items-center gap-3 rounded-lg bg-canvas p-3">
        <Avatar
          initials={partner.initials}
          tone={partner.tone}
          photoUrl={partner.photoUrl}
          size={44}
        />
        <div className="flex min-w-0 flex-col">
          <p className="text-body-md font-medium text-fg">
            {t('summary', { name: partner.name, percent: partner.match })}
          </p>
          <p className="text-caption text-fg-secondary">
            {/* Fields they hide arrive empty and are left out. */}
            {[partner.profession, partner.city, partner.theirExamName || partner.examName]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={messageId} className="text-body-md font-medium text-fg">
            <span className="md:hidden">{t('messageOptional')}</span>
            <span className="hidden md:inline">{t('message')}</span>
          </label>
          <span aria-hidden className="hidden text-caption text-fg-tertiary md:inline">
            {t('optional')}
          </span>
        </div>
        <textarea
          id={messageId}
          data-autofocus={isTouch ? undefined : true}
          value={message}
          maxLength={maxLength}
          onChange={(event) => setMessage(event.target.value)}
          className={cn(
            'h-[88px] w-full resize-none rounded-md border border-line bg-subtle px-4 py-3 text-body-md text-fg outline-none md:h-24',
            'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
            'focus:border-focus focus:bg-surface focus:shadow-focus',
          )}
        />
      </div>

      <p id={noteId} className="hidden text-caption text-fg-tertiary md:block">
        {t('note', { firstName: partner.firstName })}
      </p>
      <Link href={SHELL_ROUTES.calendar} className={cn(LINK, 'hidden self-start md:inline')}>
        {t('invite')}
      </Link>

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onCancel}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          isLoading={isSending}
          loadingLabel={t('sending')}
          className="max-md:h-12"
        >
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}
