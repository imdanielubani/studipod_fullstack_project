'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { notify } from '@/components/ui/toast';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import {
  BlockPartnerDialog,
  ReportPartnerDialog,
  type PartnerReport,
} from '@/features/matching/components/my-partners/partner-dialogs';
import { ProfileDialog } from '@/features/matching/components/profile/profile-dialog';
import {
  findProfile,
  SAMPLE_PARTNERS,
  type Partner,
} from '@/features/matching/lib/sample-partners';

import { useMessagesStore } from '../lib/messages-store';
import {
  clockTime,
  ME,
  PEOPLE,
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
function asPartner(person: Person): Partner {
  return {
    id: person.id,
    name: person.name,
    firstName: person.firstName,
    profession: person.profession,
    initials: person.initials,
    tone: person.tone,
    city: person.city,
    since: 'today',
    sessions: 0,
    status: { kind: 'new' },
    profileId: person.profileId,
  };
}

/** Text a message shows, for Copy and Report. */
export function textOf(item: MessageItem): string {
  if (item.kind === 'text') return item.text;
  if (item.kind === 'resource') return item.title;
  return `${item.invite.title} · ${item.invite.when}`;
}

/**
 * Everything the conversation's ⋯ and each message's ⋯ can do, with the popups they open
 * (all centred) and the toasts that confirm them. UI only: changes stay in memory.
 */
export function useConversationActions(conversation: Conversation) {
  const t = useTranslations('Messages');
  const router = useRouter();
  const store = useMessagesStore.getState;
  const person = conversation.personId ? PEOPLE[conversation.personId] : null;
  const name = person ? nameOf(person.id) : titleOf(conversation);
  const isGroup = conversation.kind === 'group';

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [blockTarget, setBlockTarget] = useState<Partner | null>(null);
  const [reportTarget, setReportTarget] = useState<Partner | null>(null);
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

  const block = (note: string) => {
    store().setBlocked(conversation.id, true, note);
  };
  const unblock = () => {
    store().setBlocked(conversation.id, false);
    toast('unblocked', t('toasts.unblockedTitle', { name }), t('toasts.unblockedBody'));
  };

  const setMuted = (isMuted: boolean) => {
    store().setMuted(conversation.id, isMuted);
    const title = titleOf(conversation);
    const shown = isGroup ? title : name;
    if (isMuted) toast('muted', t('toasts.mutedTitle'), t('toasts.mutedBody', { name: shown }));
    else toast('muted', t('toasts.unmutedTitle'), t('toasts.unmutedBody', { name: shown }));
  };

  const setArchived = (isArchived: boolean) => {
    store().setArchived(conversation.id, isArchived);
    const shown = isGroup ? titleOf(conversation) : name;
    if (!isArchived) {
      toast('archived', t('toasts.unarchivedTitle'), t('toasts.unarchivedBody', { name: shown }));
      return;
    }
    const undo = { label: t('undo'), onClick: () => store().setArchived(conversation.id, false) };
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
    const body = isGroup ? t('toasts.deletedGroupBody') : t('toasts.deletedBody', { name });
    toast('deleted', t('toasts.deletedTitle'), body, {
      label: t('undo'),
      onClick: () => store().restoreMessage(conversation.id, removed.item, removed.index),
    });
  };

  const sendMessageReport = (message: ReportedMessage, report: MessageReport) => {
    setReportedMessage(null);
    const reporter = nameOf(message.from);
    if (report.alsoBlock) {
      block(t('notes.reportedBlocked', { name: reporter, time: clockTime() }));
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

  const sendUserReport = (_partner: Partner, report: PartnerReport) => {
    setReportTarget(null);
    if (report.alsoBlock) {
      block(t('notes.blocked', { name, time: clockTime() }));
      toast('report', t('toasts.reportedTitle'), t('toasts.reportedBlockedBody', { name }));
      return;
    }
    toast('report', t('toasts.reportedTitle'), t('toasts.reportedUserBody', { name }));
  };

  const partnerEntry = SAMPLE_PARTNERS.find((entry) => entry.profileId === person?.profileId);
  const profile = person && isProfileOpen ? (findProfile(person.profileId) ?? null) : null;

  const dialogs: ReactNode = (
    <>
      <ProfileDialog
        profile={profile}
        relation={{
          kind: 'connected',
          since: partnerEntry?.since ?? 'today',
          sessions: partnerEntry?.sessions ?? 0,
        }}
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
            onClick: () => store().setBlocked(conversation.id, false),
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
