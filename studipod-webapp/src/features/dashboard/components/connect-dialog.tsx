'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Avatar } from '@/features/app-shell/components/avatar';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { SAMPLE_EXAM, type SamplePartner } from '../lib/sample-home';
import { LINK } from './home-card';

/** Requests go out with a short note; long essays belong in Messages once connected. */
export const CONNECT_MESSAGE_MAX = 300;

type ConnectDialogProps = {
  partner: SamplePartner | null;
  onCancel: () => void;
  onSend: (partner: SamplePartner, message: string) => void;
};

/**
 * Connect with a partner (design "connect with partner"): a 480px popup on tablet and
 * desktop, a centred card on phones. Shows who the request goes to, an optional message
 * already written for them, and what happens next.
 */
export function ConnectDialog({ partner, onCancel, onSend }: ConnectDialogProps) {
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
          onCancel={onCancel}
          onSend={onSend}
        />
      ) : null}
    </Dialog>
  );
}

type ConnectFormProps = {
  partner: SamplePartner;
  titleId: string;
  noteId: string;
  onCancel: () => void;
  onSend: (partner: SamplePartner, message: string) => void;
};

function ConnectForm({ partner, titleId, noteId, onCancel, onSend }: ConnectFormProps) {
  const t = useTranslations('Home.connect');
  const messageId = useId();
  const [message, setMessage] = useState(() =>
    t('defaultMessage', { firstName: partner.firstName, exam: SAMPLE_EXAM.name }),
  );

  return (
    <form
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(partner, message.trim());
      }}
    >
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('title', { name: partner.name })}
      </h2>

      <div className="flex items-center gap-3 rounded-lg bg-canvas p-3">
        <Avatar initials={partner.initials} tone={partner.tone} size={44} />
        <div className="flex min-w-0 flex-col">
          <p className="text-body-md font-medium text-fg">
            {t('summary', { name: partner.name, percent: partner.match })}
          </p>
          <p className="text-caption text-fg-secondary">
            {t('details', {
              profession: partner.profession,
              city: partner.city,
              exam: partner.exam,
            })}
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
          data-autofocus
          value={message}
          maxLength={CONNECT_MESSAGE_MAX}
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
        <Button type="submit" size="md" className="max-md:h-12">
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}
