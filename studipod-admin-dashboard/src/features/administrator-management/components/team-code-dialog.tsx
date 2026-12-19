'use client';

import { notify } from '@/components/ui/toast';
import { EmailCodeDialog } from '@/features/moderation-management/components/code-dialog';

import type { TeamChallenge, TeamConfirmResult } from '../api/contract';
import { useConfirmTeamChallenge, useResendTeamChallenge } from '../api/queries';
import { teamProblem } from '../lib/errors';

export { CodeNote } from '@/features/moderation-management/components/code-dialog';

/**
 * The emailed-code step of every sensitive team change (invite, role change, suspend,
 * reactivate, remove, save or delete a role). Guard rails that fail at this point (someone
 * else changed the team meanwhile) show as a warning and close the dialog.
 */
export function TeamCodeDialog({
  challenge,
  phrase,
  confirmLabel,
  pendingLabel,
  isDestructive = false,
  onBack,
  onClose,
  onResent,
  onDone,
}: {
  challenge: TeamChallenge;
  /** "inviting Kemi Adeyemi" in "…to confirm inviting Kemi Adeyemi." */
  phrase: string;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive?: boolean;
  onBack: () => void;
  onClose: () => void;
  onResent: (challenge: TeamChallenge) => void;
  onDone: (result: TeamConfirmResult) => void;
}) {
  const confirm = useConfirmTeamChallenge();
  const resend = useResendTeamChallenge();
  return (
    <EmailCodeDialog<TeamConfirmResult, TeamChallenge>
      challenge={challenge}
      phrase={phrase}
      confirmLabel={confirmLabel}
      pendingLabel={pendingLabel}
      isDestructive={isDestructive}
      toastPrefix="team"
      confirm={(code, callbacks) =>
        confirm.mutate({ challengeId: challenge.challengeId, code }, callbacks)
      }
      isConfirming={confirm.isPending}
      resend={(callbacks) => resend.mutate(challenge.challengeId, callbacks)}
      isResending={resend.isPending}
      onBack={onBack}
      onClose={onClose}
      onExpired={onBack}
      onResent={onResent}
      onDone={onDone}
      onProblem={(_code, error) => {
        const problem = teamProblem(error);
        if (!problem) return false;
        notify.warning({ id: 'team-problem', title: 'This can’t be done', description: problem });
        onClose();
        return true;
      }}
    />
  );
}
