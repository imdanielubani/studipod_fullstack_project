'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import type { GroupDetail } from '@/features/groups/api';
import { ConfirmDialog, type Confirmation } from '@/features/groups/components/confirm-dialog';
import { useGroupToasts } from '@/features/groups/components/group-bits';
import { useReportGroupFlow } from '@/features/groups/components/report-group-dialog';
import { useLeaveGroup } from '@/features/groups/hooks/use-groups';
import { mustTransferBeforeLeaving } from '@/features/groups/lib/group-abilities';
import { groupProblemOf } from '@/features/groups/lib/group-problems';

import { titleOf, type Conversation } from '../lib/sample-messages';

/**
 * Leave group and Report group from Group info, the same way as on the group's page: Leave
 * asks first (an owner with other members is told to hand the group on), and Report opens
 * the report popup. Live group chats send both to the Groups API; the sample (no group id)
 * only shows the outcome. `onLeft(quiet)`: the chat goes from Messages; `quiet` when the
 * report's toast already said so.
 */
export function useGroupChatActions(conversation: Conversation, onLeft: (quiet: boolean) => void) {
  const t = useTranslations('Groups');
  const toasts = useGroupToasts();
  const leave = useLeaveGroup();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const groupId = conversation.group?.groupId ?? null;
  const name = titleOf(conversation);
  const report = useReportGroupFlow({ onLeft: () => onLeft(true) });
  const close = () => setConfirmation(null);

  const explainTransfer = () =>
    setConfirmation({
      icon: 'info',
      title: t('confirm.ownerMustTransferTitle'),
      body: t('confirm.ownerMustTransferBody'),
    });

  const confirmLeave = () => {
    if (!groupId) {
      close();
      onLeft(false);
      return;
    }
    leave.mutate(groupId, {
      onSuccess: () => {
        close();
        onLeft(false);
      },
      onError: (error) => {
        if (groupProblemOf(error) === 'ownerMustTransfer') {
          explainTransfer();
          return;
        }
        close();
        toasts.failed('left', error);
      },
    });
  };

  /** Group info › Leave group: asks first. `detail` is the group, once it has loaded. */
  const askLeave = (detail: GroupDetail | null) => {
    if (detail && mustTransferBeforeLeaving(detail)) {
      explainTransfer();
      return;
    }
    setConfirmation({
      icon: 'logout',
      isDanger: true,
      title: t('confirm.leaveTitle', { name }),
      body: t('confirm.leaveBody'),
      action: t('confirm.leaveAction'),
      onConfirm: confirmLeave,
    });
  };

  /** Group info › Report group (only offered to members who aren't the owner). */
  const askReport = () => report.open({ id: groupId, name, isMember: true });

  const dialogs: ReactNode = (
    <>
      <ConfirmDialog confirmation={confirmation} isBusy={leave.isPending} onCancel={close} />
      {report.dialog}
    </>
  );

  return { askLeave, askReport, dialogs };
}
