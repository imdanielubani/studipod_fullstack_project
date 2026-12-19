'use client';

import { Mail, UserPlus } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { SelectField } from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { useAllRoles } from '@/features/role-management/api/queries';

import { STAFF_EMAIL_DOMAIN, TEAM_LIMITS, type TeamChallenge } from '../../api/contract';
import { useInviteAdministrator } from '../../api/queries';
import { rejectedFields, teamProblem } from '../../lib/errors';
import { CodeNote, TeamCodeDialog } from '../team-code-dialog';

type Values = { firstName: string; lastName: string; email: string; roleId: string };
type Errors = Partial<Record<keyof Values, string>>;

const EMPTY: Values = { firstName: '', lastName: '', email: '', roleId: '' };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;

/** Client checks before the API: every field, and a work address on the staff domain. */
export function checkInvite(values: Values): Errors {
  const errors: Errors = {};
  if (!values.firstName.trim()) errors.firstName = 'Enter their first name.';
  if (!values.lastName.trim()) errors.lastName = 'Enter their last name.';
  const email = values.email.trim().toLowerCase();
  if (!email) errors.email = 'Enter their work email.';
  else if (!EMAIL_PATTERN.test(email) || !email.endsWith(`@${STAFF_EMAIL_DOMAIN}`)) {
    errors.email = `Use their @${STAFF_EMAIL_DOMAIN} work email.`;
  }
  if (!values.roleId) errors.roleId = 'Choose a role.';
  return errors;
}

/**
 * Admin users › Invite a user: name, work email and role, then the code emailed to the
 * inviter. The invited person gets a link to set their password (it lasts 72 hours).
 */
export function InviteDialog({ onClose }: { onClose: () => void }) {
  const roles = useAllRoles();
  const invite = useInviteAdministrator();
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<TeamChallenge | null>(null);
  const fullName = `${values.firstName.trim()} ${values.lastName.trim()}`;

  const set = (field: keyof Values) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = () => {
    const found = checkInvite(values);
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) return;
    invite.mutate(
      {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim().toLowerCase(),
        roleId: values.roleId,
      },
      {
        onSuccess: setChallenge,
        onError: (error) => {
          const fields = rejectedFields(error);
          if (fields.size > 0) {
            setErrors({
              ...(fields.has('firstName') ? { firstName: 'Check their first name.' } : {}),
              ...(fields.has('lastName') ? { lastName: 'Check their last name.' } : {}),
              ...(fields.has('email')
                ? { email: `Use their @${STAFF_EMAIL_DOMAIN} work email.` }
                : {}),
              ...(fields.has('roleId') ? { roleId: 'Choose a role.' } : {}),
            });
            return;
          }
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
        phrase={`inviting ${fullName}`}
        confirmLabel="Send invitation"
        pendingLabel="Sending…"
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onResent={setChallenge}
        onDone={() => {
          notify.success({
            id: 'team-invited',
            title: `Invitation sent to ${fullName}`,
            description: 'Their link to set a password lasts 72 hours.',
          });
          onClose();
        }}
      />
    );
  }

  const isPending = invite.isPending;
  const roleOptions = (roles.data?.items ?? []).map((role) => ({
    value: role.id,
    label: role.name,
  }));
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={UserPlus}
      tone="brand"
      title="Invite a user"
      description="They get an email with a link to set their password and sign in."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending} loadingLabel="Sending code…">
            Continue
          </Button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <TextField
          label="First name"
          value={values.firstName}
          maxLength={TEAM_LIMITS.name}
          onChange={(event) => set('firstName')(event.target.value)}
          error={errors.firstName}
          disabled={isPending}
          autoComplete="off"
        />
        <TextField
          label="Last name"
          value={values.lastName}
          maxLength={TEAM_LIMITS.name}
          onChange={(event) => set('lastName')(event.target.value)}
          error={errors.lastName}
          disabled={isPending}
          autoComplete="off"
        />
      </div>
      <TextField
        label="Work email"
        type="email"
        leadingIcon={Mail}
        placeholder={`name@${STAFF_EMAIL_DOMAIN}`}
        value={values.email}
        maxLength={TEAM_LIMITS.email}
        onChange={(event) => set('email')(event.target.value)}
        error={errors.email}
        helper={`Only @${STAFF_EMAIL_DOMAIN} addresses can be invited.`}
        disabled={isPending}
        autoComplete="off"
      />
      <SelectField
        label="Role"
        options={roleOptions}
        value={values.roleId}
        onChange={set('roleId')}
        placeholder={roles.isPending ? 'Loading roles…' : 'Choose a role'}
        error={errors.roleId}
        helper="You can only give a role whose permissions you have yourself."
        disabled={isPending || roles.isPending}
      />
      <EffectList
        title="What happens next"
        items={[
          'They get a link to set their password, valid for 72 hours',
          'They sign in with their password and a code sent to their work email',
          'The invitation is recorded in the audit log with your name',
        ]}
        tone="neutral"
      />
      <CodeNote />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
