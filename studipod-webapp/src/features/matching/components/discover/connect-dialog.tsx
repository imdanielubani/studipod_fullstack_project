'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';

import { CONNECT_MESSAGE_MAX, MY_EXAMS, type Candidate } from '../../lib/sample-partners';
import { PersonAvatar, TEXTAREA } from '../partner-bits';

type ConnectDialogProps = {
  candidate: Candidate | null;
  onCancel: () => void;
  onSend: (candidate: Candidate, message: string) => void;
  /** After the closing animation: where focus goes (the card's button has changed). */
  onClosed?: () => void;
};

/**
 * Connect with a candidate (design "connect (popup)"): a centred 480px popup on tablet and
 * desktop, a bottom sheet on phones. Who the request goes to, an optional note already
 * written for them, and what happens next.
 */
export function ConnectDialog({ candidate, onCancel, onSend, onClosed }: ConnectDialogProps) {
  const titleId = useId();
  const noteId = useId();
  const [shown, setShown] = useState(candidate);
  if (candidate && candidate !== shown) setShown(candidate);

  return (
    <Dialog
      open={candidate !== null}
      labelledBy={titleId}
      describedBy={noteId}
      onDismiss={onCancel}
      onClosed={onClosed}
      className="md:w-[480px]"
      contentClassName="pb-[max(24px,env(safe-area-inset-bottom))] md:pb-6"
    >
      {shown ? (
        <ConnectForm
          key={shown.id}
          candidate={shown}
          titleId={titleId}
          noteId={noteId}
          onCancel={onCancel}
          onSend={onSend}
        />
      ) : null}
    </Dialog>
  );
}

type ConnectFormProps = Omit<ConnectDialogProps, 'candidate' | 'onClosed'> & {
  candidate: Candidate;
  titleId: string;
  noteId: string;
};

function ConnectForm({ candidate, titleId, noteId, onCancel, onSend }: ConnectFormProps) {
  const t = useTranslations('Partners');
  const messageId = useId();
  const examName = MY_EXAMS.find((exam) => exam.id === candidate.exam)?.name ?? '';
  const [message, setMessage] = useState(() =>
    t('connect.defaultMessage', { firstName: candidate.firstName, exam: examName }),
  );

  return (
    <form
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(candidate, message.trim());
      }}
    >
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('connect.title', { name: candidate.name })}
      </h2>

      <div className="flex items-center gap-3 rounded-lg bg-canvas p-3">
        <PersonAvatar initials={candidate.initials} tone={candidate.tone} size={44} />
        <div className="flex min-w-0 flex-col">
          <p className="text-body-md font-medium text-fg">
            {t('connect.summary', { name: candidate.name, percent: candidate.match })}
          </p>
          <p className="text-caption text-fg-secondary">
            {t('connect.details', {
              profession: candidate.profession,
              city: candidate.city,
              exam: examName,
            })}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={messageId} className="text-body-md font-medium text-fg">
            <span className="md:hidden">{t('connect.messageOptional')}</span>
            <span className="hidden md:inline">{t('connect.message')}</span>
          </label>
          <span aria-hidden className="hidden text-caption text-fg-tertiary md:inline">
            {t('connect.optional')}
          </span>
        </div>
        <textarea
          id={messageId}
          data-autofocus
          value={message}
          maxLength={CONNECT_MESSAGE_MAX}
          onChange={(event) => setMessage(event.target.value)}
          className={`${TEXTAREA} h-[88px] md:h-24`}
        />
      </div>

      <p id={noteId} className="text-caption text-fg-tertiary">
        {t('connect.note', { firstName: candidate.firstName })}
      </p>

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
          {t('connect.send')}
        </Button>
      </DialogActions>
    </form>
  );
}
