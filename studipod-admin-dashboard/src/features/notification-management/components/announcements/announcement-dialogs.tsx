'use client';

import { CalendarClock, CalendarX, Megaphone } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { CodeNote, EmailCodeDialog } from '@/features/moderation-management/components/code-dialog';

import {
  NOTIFICATION_ERROR_CODES as CODES,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementChallenge,
  type AnnouncementInput,
} from '../../api/contract';
import { useConfirmAnnouncement, useResendAnnouncementCode } from '../../api/queries';
import {
  audienceWords,
  browserTimeZone,
  channelsLine,
  people,
  scheduleWhen,
  scheduleWhenInline,
} from '../../lib/announcements';
import { DetailList } from '../notifications-ui';

/** The confirm step: what will be sent, on which channels, to whom and when. */
export function ReviewAnnouncementDialog({
  input,
  audience,
  reach,
  isPending,
  onSend,
  onClose,
}: {
  input: AnnouncementInput;
  /** The audience with names. */
  audience: AnnouncementAudience;
  /** How many it reaches now; undefined while unknown. */
  reach: number | undefined;
  isPending: boolean;
  onSend: () => void;
  onClose: () => void;
}) {
  const scheduledAt = input.scheduledAt;
  const who = audienceWords(audience);
  const sentence = reach === undefined ? who : `${who}: ${people(reach)}`;
  const effects = [
    scheduledAt
      ? `It goes out ${scheduleWhenInline(scheduledAt)}, to everyone in this audience who has an account by then.`
      : 'Everyone in this audience gets it in the app straight away.',
    input.push || input.email
      ? 'Push and email follow each person’s notification settings and quiet hours.'
      : 'No push or email is sent.',
    'Suspended, blocked and closed accounts get nothing.',
    scheduledAt
      ? 'You or another administrator can cancel it until it starts. Once it starts, it can’t be taken back.'
      : 'It can’t be taken back once it’s sent.',
  ];
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={scheduledAt ? CalendarClock : Megaphone}
      tone="brand"
      size="wide"
      title={scheduledAt ? 'Schedule this announcement?' : 'Send this announcement?'}
      description={sentence}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Back to editing
          </Button>
          <Button onClick={onSend} isLoading={isPending} loadingLabel="Sending code…">
            Send code
          </Button>
        </>
      }
      footerClassName="max-sm:[&>*]:flex-1"
    >
      <DetailList
        label="Announcement"
        rows={[
          { label: 'Title', value: input.title },
          { label: 'Message', value: input.body },
          { label: 'Channels', value: channelsLine(input) },
          {
            label: 'When',
            value: scheduledAt
              ? `${scheduleWhen(scheduledAt)} (${browserTimeZone(new Date(scheduledAt))})`
              : 'As soon as you confirm the code',
          },
        ]}
      />
      <EffectList title="What happens" items={effects} tone="brand" />
      <CodeNote />
    </DialogFrame>
  );
}

/** The emailed 6-digit code that confirms sending. */
export function AnnouncementCodeDialog({
  isScheduled,
  challenge,
  onResent,
  onBack,
  onClose,
  onDone,
  onTooSoon,
}: {
  isScheduled: boolean;
  challenge: AnnouncementChallenge;
  onResent: (challenge: AnnouncementChallenge) => void;
  onBack: () => void;
  onClose: () => void;
  onDone: (announcement: Announcement) => void;
  onTooSoon: (error: unknown) => void;
}) {
  const confirm = useConfirmAnnouncement();
  const resend = useResendAnnouncementCode();
  return (
    <EmailCodeDialog<Announcement, AnnouncementChallenge>
      challenge={challenge}
      phrase={isScheduled ? 'scheduling this announcement' : 'sending this announcement'}
      confirmLabel={isScheduled ? 'Schedule announcement' : 'Send announcement'}
      pendingLabel={isScheduled ? 'Scheduling…' : 'Sending…'}
      toastPrefix="announcement"
      confirm={(code, callbacks) =>
        confirm.mutate({ challengeId: challenge.challengeId, code }, callbacks)
      }
      isConfirming={confirm.isPending}
      resend={(callbacks) => resend.mutate(challenge.challengeId, callbacks)}
      isResending={resend.isPending}
      onBack={onBack}
      onClose={onClose}
      onExpired={onClose}
      onResent={onResent}
      onDone={onDone}
      onProblem={(code, error) => {
        if (code === CODES.announcementTooSoon || code === CODES.announcementTimeTaken) {
          onTooSoon(error);
          return true;
        }
        if (code === CODES.queueUnavailable) {
          notify.error({
            id: 'announcement-queue-unavailable',
            title: 'Sending isn’t available right now',
            description:
              'The sending queue didn’t answer, so nothing was sent. Try again in a few minutes.',
          });
          return true;
        }
        return false;
      }}
    />
  );
}

/** Cancelling a scheduled announcement: nobody gets it. */
export function CancelAnnouncementDialog({
  announcement,
  isPending,
  onConfirm,
  onClose,
}: {
  announcement: Announcement;
  isPending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const when = announcement.scheduledAt ? scheduleWhenInline(announcement.scheduledAt) : null;
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={CalendarX}
      tone="danger"
      title="Cancel this announcement?"
      description={`“${announcement.title}”${when ? `, planned to go out ${when},` : ''} won’t be sent to anyone. To send it later, write it again.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Keep it
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            isLoading={isPending}
            loadingLabel="Cancelling…"
          >
            Cancel announcement
          </Button>
        </>
      }
      footerClassName="max-sm:[&>*]:flex-1"
    />
  );
}
