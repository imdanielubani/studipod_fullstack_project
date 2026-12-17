'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';

import type { CandidateCard, StudyTime } from '../../api/contract';
import { toneFor } from '../../lib/discover-filters';
import { PersonAvatar, TEXTAREA } from '../partner-bits';
import { SuggestTimesField } from '../suggest-times-field';

/** Who a request goes to: a Discover card or an opened profile. */
export type ConnectTarget = Pick<
  CandidateCard,
  | 'id'
  | 'name'
  | 'firstName'
  | 'initials'
  | 'photoUrl'
  | 'profession'
  | 'city'
  | 'match'
  | 'examId'
  | 'matchKind'
  | 'theirExamName'
>;

type ConnectDialogProps = {
  candidate: ConnectTarget | null;
  /** The candidate's own exam the request is about (the one the match is on). */
  examName: string;
  /** From the admin dashboard's rules. */
  noteMaxLength: number;
  expiryDays: number;
  isSending: boolean;
  onCancel: () => void;
  /** The note and up to three of your study times (both optional). */
  onSend: (candidate: ConnectTarget, message: string, times: StudyTime[]) => void;
  /** After the closing animation: where focus goes (the card's button has changed). */
  onClosed?: () => void;
};

/**
 * Connect with a candidate (design "connect (popup)"): a centred 480px popup on tablet and
 * desktop, a centred card on phones (scrolling inside when tall). Who the request goes to,
 * an optional note already written for them, up to three of your study times to suggest
 * (the ones you're both free first), and what happens next.
 */
export function ConnectDialog({ candidate, onClosed, ...formProps }: ConnectDialogProps) {
  const titleId = useId();
  const noteId = useId();
  const [shown, setShown] = useState(candidate);
  if (candidate && candidate !== shown) setShown(candidate);

  return (
    <Dialog
      open={candidate !== null}
      labelledBy={titleId}
      describedBy={noteId}
      onDismiss={formProps.isSending ? () => undefined : formProps.onCancel}
      onClosed={onClosed}
      className="md:w-[480px]"
    >
      {shown ? (
        <ConnectForm
          key={shown.id}
          candidate={shown}
          titleId={titleId}
          noteId={noteId}
          {...formProps}
        />
      ) : null}
    </Dialog>
  );
}

type ConnectFormProps = Omit<ConnectDialogProps, 'candidate' | 'onClosed'> & {
  candidate: ConnectTarget;
  titleId: string;
  noteId: string;
};

function ConnectForm({
  candidate,
  titleId,
  noteId,
  examName,
  noteMaxLength,
  expiryDays,
  isSending,
  onCancel,
  onSend,
}: ConnectFormProps) {
  const t = useTranslations('Partners');
  const messageId = useId();
  const [times, setTimes] = useState<StudyTime[]>([]);
  // A related match names both exams: theirs isn't the same as yours.
  const [message, setMessage] = useState(() =>
    (candidate.matchKind === 'category'
      ? t('connect.defaultMessageRelated', {
          firstName: candidate.firstName,
          exam: examName,
          theirExam: candidate.theirExamName,
        })
      : t('connect.defaultMessage', { firstName: candidate.firstName, exam: examName })
    ).slice(0, noteMaxLength),
  );

  return (
    <form
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSending) onSend(candidate, message.trim(), times);
      }}
    >
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('connect.title', { name: candidate.name })}
      </h2>

      <div className="flex items-center gap-3 rounded-lg bg-canvas p-3">
        <PersonAvatar
          initials={candidate.initials}
          tone={toneFor(candidate.id)}
          photoUrl={candidate.photoUrl}
          size={44}
        />
        <div className="flex min-w-0 flex-col">
          <p className="text-body-md font-medium text-fg">
            {t('connect.summary', { name: candidate.name, percent: candidate.match })}
          </p>
          <p className="text-caption text-fg-secondary">
            {t('connect.details', {
              profession: candidate.profession,
              city: candidate.city,
              exam: candidate.theirExamName || examName,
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
          maxLength={noteMaxLength}
          onChange={(event) => setMessage(event.target.value)}
          className={`${TEXTAREA} h-[88px] md:h-24`}
        />
      </div>

      <SuggestTimesField
        recipientId={candidate.id}
        firstName={candidate.firstName}
        value={times}
        onChange={setTimes}
        disabled={isSending}
      />

      <p id={noteId} className="text-caption text-fg-tertiary">
        {t('connect.note', { firstName: candidate.firstName, days: expiryDays })}
      </p>

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={isSending}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          isLoading={isSending}
          loadingLabel={t('connect.sending')}
          className="max-md:h-12"
        >
          {t('connect.send')}
        </Button>
      </DialogActions>
    </form>
  );
}
