'use client';

import { Megaphone } from 'lucide-react';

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
  type AnnouncementChallenge,
  type AnnouncementInput,
} from '../../api/contract';
import { useConfirmAnnouncement, useResendAnnouncementCode } from '../../api/queries';
import { candidates, channelsLine } from '../../lib/announcements';
import { DetailList } from '../notifications-ui';

/** The confirm step: what will be sent, on which channels and to how many people. */
export function ReviewAnnouncementDialog({
  input,
  audience,
  isPending,
  onSend,
  onClose,
}: {
  input: AnnouncementInput;
  audience: number;
  isPending: boolean;
  onSend: () => void;
  onClose: () => void;
}) {
  const effects = [
    `${candidates(audience)} get it in the app straight away.`,
    input.push || input.email
      ? 'Push and email follow each person’s notification settings and quiet hours.'
      : 'No push or email is sent.',
    'Suspended, blocked and closed accounts get nothing.',
    'It can’t be taken back once it’s sent.',
  ];
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={Megaphone}
      tone="brand"
      size="wide"
      title="Send this announcement?"
      description={`It goes to every active candidate: ${candidates(audience)}.`}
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
          { label: 'Goes to', value: candidates(audience) },
        ]}
      />
      <EffectList title="What happens" items={effects} tone="brand" />
      <CodeNote />
    </DialogFrame>
  );
}

/** The emailed 6-digit code that confirms sending. */
export function AnnouncementCodeDialog({
  challenge,
  onResent,
  onBack,
  onClose,
  onDone,
  onTooSoon,
}: {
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
      phrase="sending this announcement to every candidate"
      confirmLabel="Send announcement"
      pendingLabel="Sending…"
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
        if (code === CODES.announcementTooSoon) {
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
