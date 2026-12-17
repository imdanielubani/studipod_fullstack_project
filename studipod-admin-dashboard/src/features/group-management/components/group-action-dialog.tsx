'use client';

import { Crown, PauseCircle, PlayCircle, Trash2, UserMinus, type LucideIcon } from 'lucide-react';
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
import { isApiError } from '@/services/http/api-error';

import {
  GROUPS_ERROR_CODES as CODES,
  GROUPS_LIMITS,
  type GroupAction,
  type GroupDetail,
  type GroupMember,
  type GroupRow,
} from '../api/contract';
import { useChangeGroup, type GroupChange } from '../api/queries';
import { ROLE_LABELS } from '../lib/format';

type ActionCopy = {
  icon: LucideIcon;
  tone: DialogTone;
  title: string;
  description: string;
  effects: ReadonlyArray<string>;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive: boolean;
  /** Shown when the group changed since the page loaded (admin_groups.invalid_state). */
  stale: string;
  toast: (group: GroupDetail) => { title: string; description: string };
};

function copyFor(action: GroupAction, group: GroupRow, member: GroupMember | null): ActionCopy {
  const name = group.name;
  const person = member?.fullName ?? 'the new group admin';
  switch (action) {
    case 'suspend':
      return {
        icon: PauseCircle,
        tone: 'warning',
        title: `Suspend ${name}?`,
        description: 'The group stays, but nothing in it can change until it’s restored.',
        effects: [
          'The group chat becomes read only for every member',
          'It leaves Discover, so no one new can join',
          'Members are told in the app and by push notification',
        ],
        confirmLabel: 'Suspend group',
        pendingLabel: 'Suspending…',
        isDestructive: false,
        stale: 'This group isn’t active any more. Close this and check its status.',
        toast: () => ({ title: `${name} is suspended`, description: 'Its members were told.' }),
      };
    case 'restore':
      return {
        icon: PlayCircle,
        tone: 'brand',
        title: `Restore ${name}?`,
        description: 'The group is active again straight away.',
        effects: [
          'Members can post in the group chat again',
          'An open group shows in Discover again',
          'Members are told in the app and by push notification',
        ],
        confirmLabel: 'Restore group',
        pendingLabel: 'Restoring…',
        isDestructive: false,
        stale: 'This group isn’t suspended any more. Close this and check its status.',
        toast: () => ({ title: `${name} is active again`, description: 'Its members were told.' }),
      };
    case 'delete':
      return {
        icon: Trash2,
        tone: 'danger',
        title: `Delete ${name}?`,
        description: 'This can’t be undone.',
        effects: [
          'The group and its chat disappear for every member',
          'Pending invitations are withdrawn',
          'Its messages are kept for Moderation',
        ],
        confirmLabel: 'Delete group',
        pendingLabel: 'Deleting…',
        isDestructive: true,
        stale: 'This group was already deleted.',
        toast: () => ({
          title: `${name} is deleted`,
          description: 'It no longer shows for its members.',
        }),
      };
    case 'removeMember':
      return {
        icon: UserMinus,
        tone: 'danger',
        title: `Remove ${person}?`,
        description: `They leave ${name} and its group chat.`,
        effects: [
          'The messages they already sent stay in the chat',
          'They can join again if the group is open, or if they’re invited',
        ],
        confirmLabel: 'Remove member',
        pendingLabel: 'Removing…',
        isDestructive: true,
        stale:
          'This can’t be done now. The group may be deleted, or they became the group admin. Close this and check the group.',
        toast: () => ({ title: `${person} was removed`, description: `They left ${name}.` }),
      };
    case 'transfer':
      return {
        icon: Crown,
        tone: 'brand',
        title: 'Change the group admin?',
        description: `Another member becomes the group admin of ${name}.`,
        effects: [
          'The new group admin can edit, delete and manage the group',
          group.owner
            ? `${group.owner.fullName} stays in the group as a moderator`
            : 'The group has no group admin now; nobody is moved',
        ],
        confirmLabel: 'Change group admin',
        pendingLabel: 'Changing…',
        isDestructive: false,
        stale:
          'This can’t be done now. The group may be deleted, or they’re already its group admin. Close this and check the group.',
        toast: (next) => ({
          title: `${next.owner?.fullName ?? person} is now the group admin of ${name}`,
          description: 'Recorded in the group’s history.',
        }),
      };
  }
}

/**
 * A change to a study group: what will happen, a required reason (kept in the audit log and
 * the group's history), then the change. To change the owner, pick a member first.
 */
export function GroupActionDialog({
  action,
  group,
  members = [],
  member = null,
  onClose,
}: {
  action: GroupAction;
  /** A list row is enough to suspend, restore or delete. */
  group: GroupRow;
  /** Everyone in the group (to choose the new owner). */
  members?: ReadonlyArray<GroupMember>;
  /** The member to remove, or the suggested new owner. */
  member?: GroupMember | null;
  onClose: () => void;
}) {
  const change = useChangeGroup();
  const candidates = members.filter((m) => m.role !== 'owner');
  const [newOwnerId, setNewOwnerId] = useState(member?.id ?? '');
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isTransfer = action === 'transfer';
  const chosen = isTransfer ? (candidates.find((m) => m.id === newOwnerId) ?? null) : member;
  const copy = copyFor(action, group, chosen);
  const isPending = change.isPending;

  const reasonError = hasTried && !reason.trim() ? 'Enter a reason before you continue.' : null;
  const ownerError = hasTried && isTransfer && !chosen ? 'Choose the new group admin.' : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    const why = reason.trim();
    if (!why || (isTransfer && !chosen)) return;
    const request: GroupChange =
      action === 'removeMember' || action === 'transfer'
        ? { kind: action, groupId: group.id, userId: chosen?.id ?? '', reason: why }
        : { kind: action, groupId: group.id, reason: why };
    change.mutate(request, {
      onSuccess: (next) => {
        notify.success({ id: `group-${action}`, ...copy.toast(next) });
        onClose();
      },
      onError: (error) => {
        if (isApiError(error) && error.code === CODES.invalidState) return setProblem(copy.stale);
        if (isApiError(error) && error.code === CODES.notFound) {
          return setProblem(
            action === 'removeMember' || action === 'transfer'
              ? 'This person isn’t in the group any more. Close this and check the members.'
              : 'This group no longer exists.',
          );
        }
        if (isApiError(error) && error.code === CODES.validation) {
          return setProblem('Check the reason: it’s required and can be up to 1,000 characters.');
        }
        notifyRequestFailure(error);
      },
    });
  };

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
            loadingLabel={copy.pendingLabel}
          >
            {copy.confirmLabel}
          </Button>
        </>
      }
    >
      {isTransfer ? (
        <SelectField
          label="New group admin"
          options={candidates.map((m) => ({
            value: m.id,
            label: `${m.fullName} (${ROLE_LABELS[m.role]})`,
          }))}
          value={newOwnerId}
          onChange={setNewOwnerId}
          placeholder={candidates.length > 0 ? 'Choose a member' : 'No other members'}
          error={ownerError}
          disabled={isPending || candidates.length === 0}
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
        maxLength={GROUPS_LIMITS.reason}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log and the group’s history with your name."
        error={reasonError}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
