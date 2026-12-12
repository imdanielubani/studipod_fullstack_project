'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';

import { notify } from '@/components/ui/toast';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import {
  BlockPartnerDialog,
  ReportPartnerDialog,
  type PartnerReport,
  type PartnerTarget,
} from '@/features/matching/components/my-partners/partner-dialogs';
import { ProfileDialog } from '@/features/matching/components/profile/profile-dialog';
import { useCandidateProfile } from '@/features/matching/hooks/use-partners';
import { findProfile } from '@/features/matching/lib/sample-partners';

import type { ApiPersonReportReason, ConversationChange } from '../api';
import { useLiveMessages } from '../hooks/use-live-messages';
import { useMessagesStore } from '../lib/messages-store';
import {
  clockTime,
  ME,
  personOf,
  titleOf,
  type Conversation,
  type MessageItem,
  type Person,
} from '../lib/sample-messages';
import type { ActionMenuItem } from './action-menu';
import { GroupInfoDialog } from './group-info-dialog';
import {
  ReportMessageDialog,
  type MessageReport,
  type ReportedMessage,
} from './report-message-dialog';
import { nameOf } from './thread-items';

export type ConversationAction =
  'viewProfile' | 'book' | 'groupInfo' | 'mute' | 'markUnread' | 'archive' | 'block' | 'report';

export type MessageAction = 'copy' | 'report' | 'delete';

/** The person as Find partners' block and report popups expect them. */
function asPartner(person: Person): PartnerTarget {
  return { id: person.id, name: person.name, firstName: person.firstName };
}

/** Text a message shows, for Copy and Report. */
export function textOf(item: MessageItem): string {
  if (item.kind === 'text') return item.text;
  if (item.kind === 'resource') return item.title;
  return `${item.invite.title} · ${item.invite.when}`;
}

/** Find partners' "no-show" is the Messages API's "noShow". */
export function toApiPersonReason(reason: PartnerReport['reason']): ApiPersonReportReason {
  return reason === 'no-show' ? 'noShow' : reason;
}

/**
 * Everything the conversation's ⋯ and each message's ⋯ can do, with the popups they open
 * (all centred) and the toasts that confirm them. Each change shows at once; live
 * conversations (`isLive`) also send it to the API, and a failure says so.
 */
export function useConversationActions(conversation: Conversation, isLive = false) {
  const t = useTranslations('Messages');
  const router = useRouter();
  const store = useMessagesStore.getState;
  const live = useLiveMessages();
  const person = conversation.personId ? personOf(conversation.personId) : null;
  const name = person ? nameOf(person.id) : titleOf(conversation);
  const isGroup = conversation.kind === 'group';

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [blockTarget, setBlockTarget] = useState<PartnerTarget | null>(null);
  const [reportTarget, setReportTarget] = useState<PartnerTarget | null>(null);
  const [reportedMessage, setReportedMessage] = useState<ReportedMessage | null>(null);

  const toast = (
    id: string,
    title: string,
    description: string,
    action?: { label: string; onClick: () => void },
  ) =>
    notify.success({
      id: `messages-${id}`,
      title,
      description,
      dismissLabel: t('toastDismiss'),
      action,
    });

  const failed = () =>
    notify.error({
      id: 'messages-action',
      title: t('toasts.actionFailedTitle'),
      description: t('toasts.actionFailedBody'),
      dismissLabel: t('toastDismiss'),
    });
  /** Live only: sends a change; the API's next answer replaces the screen's copy. */
  const sync = (run: () => Promise<unknown>) => {
    if (isLive) run().catch(failed);
  };
  const save = (change: ConversationChange) => sync(() => live.update(conversation.id, change));

  /** `alreadySent`: a report with "also block" blocks them on the API's side. */
  const block = (note: string, alreadySent = false) => {
    store().setBlocked(conversation.id, true, note);
    const personId = conversation.personId;
    if (personId && !alreadySent) sync(() => live.block(personId));
  };
  const setUnblocked = () => {
    store().setBlocked(conversation.id, false);
    const personId = conversation.personId;
    if (personId) sync(() => live.unblock(personId));
  };
  const unblock = () => {
    setUnblocked();
    toast('unblocked', t('toasts.unblockedTitle', { name }), t('toasts.unblockedBody'));
  };

  const setMuted = (isMuted: boolean) => {
    store().setMuted(conversation.id, isMuted);
    save({ isMuted });
    const title = titleOf(conversation);
    const shown = isGroup ? title : name;
    if (isMuted) toast('muted', t('toasts.mutedTitle'), t('toasts.mutedBody', { name: shown }));
    else toast('muted', t('toasts.unmutedTitle'), t('toasts.unmutedBody', { name: shown }));
  };

  const archive = (isArchived: boolean) => {
    store().setArchived(conversation.id, isArchived);
    save({ isArchived });
  };

  const setArchived = (isArchived: boolean) => {
    archive(isArchived);
    const shown = isGroup ? titleOf(conversation) : name;
    if (!isArchived) {
      toast('archived', t('toasts.unarchivedTitle'), t('toasts.unarchivedBody', { name: shown }));
      return;
    }
    const undo = { label: t('undo'), onClick: () => archive(false) };
    if (isGroup) {
      toast(
        'archived',
        t('toasts.groupArchivedTitle'),
        t('toasts.groupArchivedBody', { name: shown }),
        undo,
      );
    } else {
      toast('archived', t('toasts.archivedTitle'), t('toasts.archivedBody', { name: shown }), undo);
    }
  };

  const conversationMenu: ActionMenuItem<ConversationAction>[] = isGroup
    ? [
        { id: 'groupInfo', label: t('menu.groupInfo'), icon: 'info' },
        { id: 'mute', label: t(conversation.isMuted ? 'menu.unmute' : 'menu.mute'), icon: 'bell' },
        { id: 'markUnread', label: t('menu.markUnread'), icon: 'mail' },
        {
          id: 'archive',
          label: t(conversation.isArchived ? 'menu.unarchiveGroup' : 'menu.archiveGroup'),
          icon: 'folder',
        },
      ]
    : [
        { id: 'viewProfile', label: t('menu.viewProfile'), icon: 'user' },
        { id: 'book', label: t('menu.book'), icon: 'calendar' },
        { id: 'mute', label: t(conversation.isMuted ? 'menu.unmute' : 'menu.mute'), icon: 'bell' },
        { id: 'markUnread', label: t('menu.markUnread'), icon: 'mail' },
        {
          id: 'archive',
          label: t(conversation.isArchived ? 'menu.unarchive' : 'menu.archive'),
          icon: 'folder',
        },
        ...(conversation.isBlocked
          ? []
          : [
              {
                id: 'block' as const,
                label: t('menu.block', { name }),
                icon: 'x' as const,
                isDanger: true,
                dividerBefore: true,
              },
            ]),
        {
          id: 'report',
          label: t('menu.report', { name }),
          icon: 'alert',
          isDanger: true,
          dividerBefore: conversation.isBlocked,
        },
      ];

  const onConversationAction = (action: ConversationAction) => {
    switch (action) {
      case 'viewProfile':
        setIsProfileOpen(true);
        break;
      case 'book':
        router.push(SHELL_ROUTES.sessions);
        break;
      case 'groupInfo':
        setIsGroupInfoOpen(true);
        break;
      case 'mute':
        setMuted(!conversation.isMuted);
        break;
      case 'markUnread':
        store().markUnread(conversation.id);
        save({ isMarkedUnread: true });
        toast(
          'unread',
          t('toasts.markedUnreadTitle'),
          t('toasts.markedUnreadBody', { name: isGroup ? titleOf(conversation) : name }),
        );
        break;
      case 'archive':
        setArchived(!conversation.isArchived);
        break;
      case 'block':
        if (person) setBlockTarget(asPartner(person));
        break;
      case 'report':
        if (person) setReportTarget(asPartner(person));
        break;
    }
  };

  const messageMenu = (item: MessageItem): ActionMenuItem<MessageAction>[] => [
    { id: 'copy', label: t('messageActions.copy'), icon: 'card' },
    ...(item.from === ME
      ? []
      : [
          {
            id: 'report' as const,
            label: t('messageActions.report'),
            icon: 'alert' as const,
            isDanger: true,
          },
        ]),
    { id: 'delete', label: t('messageActions.delete'), icon: 'x', dividerBefore: true },
  ];

  const onMessageAction = (item: MessageItem, action: MessageAction) => {
    if (action === 'copy') {
      const copy = navigator.clipboard?.writeText(textOf(item));
      if (!copy) {
        toast('copy', t('toasts.copyFailedTitle'), t('toasts.copyFailedBody'));
        return;
      }
      copy.then(
        () => toast('copy', t('toasts.copiedTitle'), t('toasts.copiedBody')),
        () => toast('copy', t('toasts.copyFailedTitle'), t('toasts.copyFailedBody')),
      );
      return;
    }
    if (action === 'report') {
      if (item.from === ME) return;
      setReportedMessage({ id: item.id, from: item.from, text: textOf(item), time: item.time });
      return;
    }
    const removed = store().removeMessage(conversation.id, item.id);
    if (!removed) return;
    const restore = () => store().restoreMessage(conversation.id, removed.item, removed.index);
    // Live: saved straight away; Undo asks the API to show it again.
    if (isLive) {
      void live.deleteForMe(conversation.id, item.id).then((isDeleted) => {
        if (isDeleted) return;
        restore();
        notify.error({
          id: 'messages-deleted',
          title: t('toasts.deleteFailedTitle'),
          description: t('toasts.deleteFailedBody'),
          dismissLabel: t('toastDismiss'),
        });
      });
    }
    const body = isGroup ? t('toasts.deletedGroupBody') : t('toasts.deletedBody', { name });
    toast('deleted', t('toasts.deletedTitle'), body, {
      label: t('undo'),
      onClick: () => {
        if (isLive) void live.undoDelete(conversation.id, item.id);
        restore();
      },
    });
  };

  const sendMessageReport = (message: ReportedMessage, report: MessageReport) => {
    setReportedMessage(null);
    const reporter = nameOf(message.from);
    sync(() =>
      live.report({
        conversationId: conversation.id,
        messageIds: [message.id],
        reason: report.reason,
        ...(report.details ? { details: report.details } : {}),
        alsoBlock: report.alsoBlock,
      }),
    );
    if (report.alsoBlock) {
      block(t('notes.reportedBlocked', { name: reporter, time: clockTime() }), true);
      toast(
        'report',
        t('toasts.reportedTitle'),
        t('toasts.reportedBlockedBody', { name: reporter }),
      );
      return;
    }
    store().addNote(conversation.id, t('notes.reported', { time: clockTime() }), 'neutral');
    toast('report', t('toasts.reportedTitle'), t('toasts.reportedMessageBody'));
  };

  const sendUserReport = (_partner: PartnerTarget, report: PartnerReport) => {
    setReportTarget(null);
    sync(() =>
      live.report({
        conversationId: conversation.id,
        reason: toApiPersonReason(report.reason),
        ...(report.details ? { details: report.details } : {}),
        alsoBlock: report.alsoBlock,
      }),
    );
    if (report.alsoBlock) {
      block(t('notes.blocked', { name, time: clockTime() }), true);
      toast('report', t('toasts.reportedTitle'), t('toasts.reportedBlockedBody', { name }));
      return;
    }
    toast('report', t('toasts.reportedTitle'), t('toasts.reportedUserBody', { name }));
  };

  const profileId = person && isProfileOpen ? person.profileId : null;
  // Live: the partner's profile from Find partners; otherwise the sample profile.
  const liveProfile = useCandidateProfile(isLive ? profileId : null);
  // You can only message people you're connected with.
  const profile = useMemo(() => {
    const found = isLive ? liveProfile.data : profileId ? findProfile(profileId) : undefined;
    return found ? { ...found, relation: 'connected' as const } : undefined;
  }, [isLive, liveProfile.data, profileId]);
  const profileStatus = !isLive
    ? ('ready' as const)
    : liveProfile.isError
      ? ('error' as const)
      : liveProfile.data
        ? ('ready' as const)
        : ('loading' as const);

  const dialogs: ReactNode = (
    <>
      <ProfileDialog
        open={isLive ? profileId !== null : profile !== undefined}
        profile={profile}
        status={profileStatus}
        onRetry={() => void liveProfile.refetch()}
        onClose={() => setIsProfileOpen(false)}
        onConnect={() => setIsProfileOpen(false)}
        isInConversation
      />
      <BlockPartnerDialog
        partner={blockTarget}
        hasIcon
        onCancel={() => setBlockTarget(null)}
        onConfirm={() => {
          setBlockTarget(null);
          block(t('notes.blocked', { name, time: clockTime() }));
          toast('block', t('toasts.blockedTitle', { name }), t('toasts.blockedBody'), {
            label: t('blockedBanner.action'),
            onClick: setUnblocked,
          });
        }}
      />
      <ReportPartnerDialog
        partner={reportTarget}
        onCancel={() => setReportTarget(null)}
        onSend={sendUserReport}
      />
      <ReportMessageDialog
        message={reportedMessage}
        canBlock={!isGroup && !conversation.isBlocked}
        onCancel={() => setReportedMessage(null)}
        onSend={sendMessageReport}
      />
      <GroupInfoDialog
        conversation={isGroupInfoOpen ? conversation : null}
        onClose={() => setIsGroupInfoOpen(false)}
        onToggleMute={setMuted}
        onReport={() => {
          setIsGroupInfoOpen(false);
          toast(
            'report',
            t('toasts.reportedTitle'),
            t('toasts.reportedGroupBody', { name: titleOf(conversation) }),
          );
        }}
        onLeave={() => {
          setIsGroupInfoOpen(false);
          const title = titleOf(conversation);
          router.push(SHELL_ROUTES.messages);
          store().remove(conversation.id);
          toast('left', t('toasts.leftTitle', { name: title }), t('toasts.leftBody'));
        }}
      />
    </>
  );

  return {
    name,
    conversationMenu,
    onConversationAction,
    messageMenu,
    onMessageAction,
    openGroupInfo: () => setIsGroupInfoOpen(true),
    unblock,
    unarchive: () => setArchived(false),
    dialogs,
  };
}
