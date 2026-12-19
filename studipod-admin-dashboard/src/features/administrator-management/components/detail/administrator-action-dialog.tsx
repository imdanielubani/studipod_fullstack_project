'use client';

import { PauseCircle, PlayCircle, ShieldCheck, UserMinus, type LucideIcon } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
  type DialogTone,
} from '@/features/examination-management/components/shared/dialogs';
import { useAllRoles } from '@/features/role-management/api/queries';

import {
  TEAM_LIMITS,
  type AdministratorChange,
  type AdministratorDetail,
  type TeamChallenge,
} from '../../api/contract';
import { useChangeAdministrator } from '../../api/queries';
import { teamProblem } from '../../lib/errors';
import { CodeNote, TeamCodeDialog } from '../team-code-dialog';

export type AdministratorAction = 'changeRole' | 'suspend' | 'reactivate' | 'remove';

type Copy = {
  icon: LucideIcon;
  tone: DialogTone;
  title: string;
  description: string;
  effects: ReadonlyArray<string>;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive: boolean;
  phrase: string;
  toast: string;
};

function copyFor(action: AdministratorAction, person: AdministratorDetail): Copy {
  const name = person.fullName;
  switch (action) {
    case 'changeRole':
      return {
        icon: ShieldCheck,
        tone: 'brand',
        title: `Change ${name}’s role`,
        description: 'Their access changes on their next click. Their current role is replaced.',
        effects: [
          'They get exactly the permissions of the new role',
          'Pages they can no longer open leave their sidebar',
          'The change is recorded in the audit log with your name',
        ],
        confirmLabel: 'Change role',
        pendingLabel: 'Changing…',
        isDestructive: false,
        phrase: `changing ${name}’s role`,
        toast: `${name}’s role was changed`,
      };
    case 'suspend':
      return {
        icon: PauseCircle,
        tone: 'warning',
        title: `Suspend ${name}?`,
        description: 'They can’t sign in until someone reactivates them.',
        effects: [
          'They are signed out on every device straight away',
          'Their role and history are kept',
          'The suspension is recorded in the audit log with your name',
        ],
        confirmLabel: 'Suspend',
        pendingLabel: 'Suspending…',
        isDestructive: true,
        phrase: `suspending ${name}`,
        toast: `${name} is suspended`,
      };
    case 'reactivate':
      return {
        icon: PlayCircle,
        tone: 'brand',
        title: `Reactivate ${name}?`,
        description: 'They can sign in again with their password and an emailed code.',
        effects: [
          'They get back the access of their role',
          'The change is recorded in the audit log with your name',
        ],
        confirmLabel: 'Reactivate',
        pendingLabel: 'Reactivating…',
        isDestructive: false,
        phrase: `reactivating ${name}`,
        toast: `${name} can sign in again`,
      };
    case 'remove':
      return {
        icon: UserMinus,
        tone: 'danger',
        title: `Remove ${name}?`,
        description: 'They lose access to StudiPod Admin. To bring them back, invite them again.',
        effects: [
          'They are signed out on every device straight away',
          'Their role is taken away',
          'What they did stays in the audit log',
        ],
        confirmLabel: 'Remove',
        pendingLabel: 'Removing…',
        isDestructive: true,
        phrase: `removing ${name}`,
        toast: `${name} was removed`,
      };
  }
}

/**
 * A change to an administrator: what will happen, a reason (and the new role), then the
 * code emailed to the acting administrator. Nothing changes until the code is confirmed.
 */
export function AdministratorActionDialog({
  action,
  person,
  onClose,
  onDone,
}: {
  action: AdministratorAction;
  person: AdministratorDetail;
  onClose: () => void;
  /** After the change is made (removing leaves the page). */
  onDone?: () => void;
}) {
  const change = useChangeAdministrator();
  const isRoleChange = action === 'changeRole';
  const roles = useAllRoles(isRoleChange);
  const currentRole = person.roles[0]?.id ?? '';
  const [roleId, setRoleId] = useState('');
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<TeamChallenge | null>(null);
  const copy = copyFor(action, person);

  const reasonError = hasTried && !reason.trim() ? 'Enter a reason before you continue.' : null;
  const roleError =
    hasTried && isRoleChange && (!roleId || roleId === currentRole)
      ? 'Choose a different role.'
      : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    const why = reason.trim();
    if (!why || (isRoleChange && (!roleId || roleId === currentRole))) return;
    const request: AdministratorChange = isRoleChange
      ? { kind: 'changeRole', id: person.id, roleId, reason: why }
      : { kind: action, id: person.id, reason: why };
    change.mutate(request, {
      onSuccess: setChallenge,
      onError: (error) => {
        const message = teamProblem(error);
        if (message) return setProblem(message);
        notifyRequestFailure(error);
      },
    });
  };

  if (challenge) {
    return (
      <TeamCodeDialog
        challenge={challenge}
        phrase={copy.phrase}
        confirmLabel={copy.confirmLabel}
        pendingLabel={copy.pendingLabel}
        isDestructive={copy.isDestructive}
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onResent={setChallenge}
        onDone={() => {
          notify.success({ id: `team-${action}`, title: copy.toast });
          onDone?.();
          onClose();
        }}
      />
    );
  }

  const isPending = change.isPending;
  const roleOptions = (roles.data?.items ?? []).map((role) => ({
    value: role.id,
    label: role.id === currentRole ? `${role.name} (current)` : role.name,
  }));
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={copy.icon}
      tone={copy.tone}
      title={copy.title}
      description={copy.description}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={copy.isDestructive ? 'danger' : 'primary'}
            isLoading={isPending}
            loadingLabel="Sending code…"
          >
            Continue
          </Button>
        </>
      }
    >
      {isRoleChange ? (
        <SelectField
          label="New role"
          options={roleOptions}
          value={roleId}
          onChange={setRoleId}
          placeholder={roles.isPending ? 'Loading roles…' : 'Choose a role'}
          error={roleError}
          helper="You can only give a role whose permissions you have yourself."
          disabled={isPending || roles.isPending}
        />
      ) : null}
      <EffectList
        title="What will happen"
        items={copy.effects}
        tone={copy.isDestructive ? 'danger' : 'neutral'}
      />
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={TEAM_LIMITS.reason}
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
