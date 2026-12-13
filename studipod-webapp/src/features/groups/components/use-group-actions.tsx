'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import type { GroupDetail, GroupMember, PendingInvitation } from '../api';
import {
  useAcceptInvitation,
  useCancelInvitation,
  useChangeRole,
  useDeclineInvitation,
  useDeleteGroup,
  useJoinGroup,
  useLeaveGroup,
  useRemoveMember,
  useTransferGroup,
} from '../hooks/use-groups';
import { mustTransferBeforeLeaving, type MemberAction } from '../lib/group-abilities';
import { groupProblemOf } from '../lib/group-problems';
import { ConfirmDialog, type Confirmation } from './confirm-dialog';
import { useGroupToasts } from './group-bits';
import { GroupFormDialog } from './group-form-dialog';
import { InviteDialog } from './invite-dialog';
import { useReportGroupFlow } from './report-group-dialog';

/**
 * Everything the group page can do, with the popups that ask first (Leave, Delete, Remove,
 * Make owner), Report group, and the toasts that confirm each change. A refusal from the API says why.
 */
export function useGroupActions(group: GroupDetail) {
  const t = useTranslations('Groups');
  const router = useRouter();
  const toasts = useGroupToasts();
  const join = useJoinGroup();
  const accept = useAcceptInvitation();
  const decline = useDeclineInvitation();
  const leave = useLeaveGroup();
  const remove = useDeleteGroup(group.id);
  const removeMember = useRemoveMember(group.id);
  const changeRole = useChangeRole(group.id);
  const transfer = useTransferGroup(group.id);
  const cancelInvitation = useCancelInvitation(group.id);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const close = () => setConfirmation(null);
  // Reporting and leaving in one step takes the candidate back to Groups.
  const reportFlow = useReportGroupFlow({ onLeft: () => router.push(SHELL_ROUTES.groups) });

  const explainTransfer = () =>
    setConfirmation({
      icon: 'info',
      title: t('confirm.ownerMustTransferTitle'),
      body: t('confirm.ownerMustTransferBody'),
    });

  const onLeave = () => {
    if (mustTransferBeforeLeaving(group)) {
      explainTransfer();
      return;
    }
    setConfirmation({
      icon: 'logout',
      isDanger: true,
      title: t('confirm.leaveTitle', { name: group.name }),
      body: t('confirm.leaveBody'),
      action: t('confirm.leaveAction'),
      onConfirm: () =>
        leave.mutate(group.id, {
          onSuccess: () => {
            close();
            toasts.success(
              'left',
              t('toasts.leftTitle', { name: group.name }),
              t('toasts.leftBody'),
            );
            router.push(SHELL_ROUTES.groups);
          },
          onError: (error) => {
            if (groupProblemOf(error) === 'ownerMustTransfer') {
              explainTransfer();
              return;
            }
            close();
            toasts.failed('left', error);
          },
        }),
    });
  };

  const onDelete = () =>
    setConfirmation({
      icon: 'trash',
      isDanger: true,
      title: t('confirm.deleteTitle', { name: group.name }),
      body: t('confirm.deleteBody'),
      action: t('confirm.deleteAction'),
      onConfirm: () =>
        remove.mutate(undefined, {
          onSuccess: () => {
            close();
            toasts.success(
              'deleted',
              t('toasts.deletedTitle', { name: group.name }),
              t('toasts.deletedBody'),
            );
            router.push(SHELL_ROUTES.groups);
          },
          onError: (error) => {
            close();
            toasts.failed('deleted', error);
          },
        }),
    });

  const onMemberAction = (member: GroupMember, action: MemberAction) => {
    const name = member.fullName;
    if (action === 'makeModerator' || action === 'removeModerator') {
      const role = action === 'makeModerator' ? 'moderator' : 'member';
      changeRole.mutate(
        { userId: member.id, role },
        {
          onSuccess: () =>
            toasts.success(
              'role',
              t('toasts.roleTitle'),
              t(role === 'moderator' ? 'toasts.moderatorBody' : 'toasts.memberBody', { name }),
            ),
          onError: (error) => toasts.failed('role', error),
        },
      );
      return;
    }
    if (action === 'makeOwner') {
      setConfirmation({
        icon: 'user',
        title: t('confirm.transferTitle', { name }),
        body: t('confirm.transferBody'),
        action: t('confirm.transferAction'),
        onConfirm: () =>
          transfer.mutate(member.id, {
            onSuccess: () => {
              close();
              toasts.success(
                'transferred',
                t('toasts.transferredTitle', { name }),
                t('toasts.transferredBody'),
              );
            },
            onError: (error) => {
              close();
              toasts.failed('transferred', error);
            },
          }),
      });
      return;
    }
    setConfirmation({
      icon: 'x',
      isDanger: true,
      title: t('confirm.removeTitle', { name }),
      body: t('confirm.removeBody'),
      action: t('confirm.removeAction'),
      onConfirm: () =>
        removeMember.mutate(member.id, {
          onSuccess: () => {
            close();
            toasts.success('removed', t('toasts.removedTitle', { name }), t('toasts.removedBody'));
          },
          onError: (error) => {
            close();
            toasts.failed('removed', error);
          },
        }),
    });
  };

  const onCancelInvitation = (invitation: PendingInvitation) =>
    cancelInvitation.mutate(invitation.id, {
      onSuccess: () =>
        toasts.success(
          'cancelled',
          t('toasts.cancelledTitle'),
          t('toasts.cancelledBody', { name: invitation.invitee.fullName }),
        ),
      onError: (error) => toasts.failed('cancelled', error),
    });

  const joined = () =>
    toasts.success(
      'joined',
      t('discover.joinedTitle', { name: group.name }),
      t('discover.joinedBody'),
    );

  const onJoin = () =>
    join.mutate(group.id, {
      onSuccess: joined,
      onError: (error) => toasts.failed('joined', error),
    });

  const onAccept = () => {
    if (!group.myInvitationId) return;
    accept.mutate(group.myInvitationId, {
      onSuccess: joined,
      onError: (error) => toasts.failed('joined', error),
    });
  };

  const onDecline = () => {
    if (!group.myInvitationId) return;
    decline.mutate(group.myInvitationId, {
      onSuccess: () => {
        toasts.success(
          'declined',
          t('invitations.declinedTitle'),
          t('invitations.declinedBody', { name: group.owner?.fullName ?? group.name }),
        );
        router.push(SHELL_ROUTES.groups);
      },
      onError: (error) => toasts.failed('declined', error),
    });
  };

  const isBusy =
    leave.isPending || remove.isPending || removeMember.isPending || transfer.isPending;

  const dialogs: ReactNode = (
    <>
      <ConfirmDialog confirmation={confirmation} isBusy={isBusy} onCancel={close} />
      <GroupFormDialog
        open={isEditing}
        group={group}
        onClose={() => setIsEditing(false)}
        onDone={() => setIsEditing(false)}
      />
      <InviteDialog group={isInviting ? group : null} onClose={() => setIsInviting(false)} />
      {reportFlow.dialog}
    </>
  );

  return {
    onLeave,
    onDelete,
    onEdit: () => setIsEditing(true),
    onInvite: () => setIsInviting(true),
    onReport: () =>
      reportFlow.open({ id: group.id, name: group.name, isMember: group.myRole !== null }),
    onMemberAction,
    onCancelInvitation,
    onJoin,
    onAccept,
    onDecline,
    isJoining: join.isPending || accept.isPending,
    isDeclining: decline.isPending,
    cancellingId: cancelInvitation.isPending ? (cancelInvitation.variables ?? null) : null,
    dialogs,
  };
}
