'use client';

import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import {
  CodeNote,
  TeamCodeDialog,
} from '@/features/administrator-management/components/team-code-dialog';
import { teamProblem } from '@/features/administrator-management/lib/errors';
import { plural } from '@/features/administrator-management/lib/format';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';

import { ROLE_LIMITS, type RoleDetail, type RoleInput, type TeamChallenge } from '../api/contract';
import { useUpdateRole } from '../api/queries';

/** Saving a changed role: who it affects, a reason, then the emailed code. */
export function SaveRoleDialog({
  role,
  input,
  added,
  removed,
  onClose,
  onSaved,
}: {
  role: RoleDetail;
  input: RoleInput;
  added: number;
  removed: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const update = useUpdateRole();
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<TeamChallenge | null>(null);
  const reasonError = hasTried && !reason.trim() ? 'Enter a reason before you continue.' : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!reason.trim()) return;
    update.mutate(
      { id: role.id, input: { ...input, reason: reason.trim() } },
      {
        onSuccess: setChallenge,
        onError: (error) => {
          const message = teamProblem(error);
          if (message) return setProblem(message);
          notifyRequestFailure(error);
        },
      },
    );
  };

  if (challenge) {
    return (
      <TeamCodeDialog
        challenge={challenge}
        phrase={`changes to the ${role.name} role`}
        confirmLabel="Save role"
        pendingLabel="Saving…"
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onResent={setChallenge}
        onDone={() => {
          notify.success({ id: 'team-role-saved', title: `${input.name} was saved` });
          onSaved();
          onClose();
        }}
      />
    );
  }

  const changes = [
    added > 0 ? `${plural(added, 'permission')} added` : null,
    removed > 0 ? `${plural(removed, 'permission')} taken away` : null,
  ].filter((line): line is string => line !== null);
  return (
    <DialogFrame
      open
      onClose={update.isPending ? undefined : onClose}
      icon={ShieldCheck}
      tone="brand"
      title={`Save ${input.name}?`}
      description={
        role.memberCount > 0
          ? `${plural(role.memberCount, 'person', 'people')} with this role get the change on their next click.`
          : 'Nobody holds this role yet.'
      }
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={update.isPending} loadingLabel="Sending code…">
            Continue
          </Button>
        </>
      }
    >
      <EffectList
        title="What changes"
        items={changes.length > 0 ? changes : ['The name or description']}
      />
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={ROLE_LIMITS.reason}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={reasonError}
        disabled={update.isPending}
        className="[&_textarea]:h-24"
      />
      <CodeNote />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
