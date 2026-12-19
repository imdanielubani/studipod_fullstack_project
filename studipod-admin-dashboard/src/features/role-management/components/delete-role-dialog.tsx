'use client';

import { Trash2 } from 'lucide-react';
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
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';

import { ROLE_LIMITS, type RoleDetail, type TeamChallenge } from '../api/contract';
import { useAllRoles, useDeleteRole } from '../api/queries';

/**
 * Deletes a custom role: with members, first choose the role they move to. A reason, then
 * the emailed code. Built-in roles and your own role never get here.
 */
export function DeleteRoleDialog({
  role,
  onClose,
  onDeleted,
}: {
  role: RoleDetail;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const hasMembers = role.memberCount > 0;
  const roles = useAllRoles(hasMembers);
  const remove = useDeleteRole();
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<TeamChallenge | null>(null);

  const targetError = hasTried && hasMembers && !target ? 'Choose a role to move them to.' : null;
  const reasonError = hasTried && !reason.trim() ? 'Enter a reason before you continue.' : null;
  const targetName = roles.data?.items.find((r) => r.id === target)?.name;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!reason.trim() || (hasMembers && !target)) return;
    remove.mutate(
      { id: role.id, reason: reason.trim(), reassignToRoleId: hasMembers ? target : null },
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
        phrase={`deleting the ${role.name} role`}
        confirmLabel="Delete role"
        pendingLabel="Deleting…"
        isDestructive
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onResent={setChallenge}
        onDone={() => {
          notify.success({
            id: 'team-role-deleted',
            title: `${role.name} was deleted`,
            description:
              hasMembers && targetName ? `Its members now have ${targetName}.` : undefined,
          });
          onDeleted();
          onClose();
        }}
      />
    );
  }

  const options = (roles.data?.items ?? [])
    .filter((r) => r.id !== role.id)
    .map((r) => ({ value: r.id, label: r.name }));
  const isPending = remove.isPending;
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={Trash2}
      tone="danger"
      title={`Delete ${role.name}?`}
      description="This can’t be undone."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" isLoading={isPending} loadingLabel="Sending code…">
            Continue
          </Button>
        </>
      }
    >
      {hasMembers ? (
        <SelectField
          label={`Move ${plural(role.memberCount, 'person', 'people')} to`}
          options={options}
          value={target}
          onChange={setTarget}
          placeholder={roles.isPending ? 'Loading roles…' : 'Choose a role'}
          error={targetError}
          helper="You can only choose a role whose permissions you have yourself."
          disabled={isPending || roles.isPending}
        />
      ) : null}
      <EffectList
        title="What will happen"
        tone="danger"
        items={[
          'The role disappears from every list and role picker',
          hasMembers
            ? 'Its members get the role you choose, on their next click'
            : 'Nobody holds it, so nobody’s access changes',
          'The deletion is recorded in the audit log with your name',
        ]}
      />
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={ROLE_LIMITS.reason}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={reasonError}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      <CodeNote />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
