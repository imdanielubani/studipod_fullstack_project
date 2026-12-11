'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { useMessagesStore } from '../lib/messages-store';
import {
  avatarOf,
  clockTime,
  isMessage,
  ME,
  PEOPLE,
  titleOf,
  type Conversation,
  type MessageItem,
  type ThreadItem,
} from '../lib/sample-messages';
import { ActionMenu } from './action-menu';
import { Composer } from './composer';
import { textOf, useConversationActions } from './conversation-actions';
import { GroupAvatars } from './group-info-dialog';
import { InviteCard } from './invite-card';
import { NewPartnerIntro, ThreadBanner, ThreadHeader } from './thread-parts';
import {
  BubbleRow,
  DateDivider,
  NewMessagesDivider,
  ResourceCard,
  nameOf,
  SystemNote,
  TextBubble,
  TypingIndicator,
} from './thread-items';

/** How long the sample takes to say Delivered, then Seen, after a message is sent. */
const DELIVERED_AFTER_MS = 700;
const SEEN_AFTER_MS = 1800;

type ThreadViewProps = {
  conversation: Conversation;
  /** A search result chosen in the list: that message is ringed and scrolled to. */
  highlightId: string | null;
};

/**
 * One conversation (design "Messages / thread"): who it's with, the messages by day, and the
 * composer. Tablet and desktop: the right pane, its messages scrolling inside. Phones: a full
 * screen under the top bar (Back, the name, ⋯), the composer pinned to the bottom.
 */
export function ThreadView({ conversation, highlightId }: ThreadViewProps) {
  const t = useTranslations('Messages');
  const isWide = useMediaQuery(TABLET_UP);
  const isOnline = useOnlineStatus();
  const actions = useConversationActions(conversation);
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [draft, setDraft] = useState('');
  const [popupMessageId, setPopupMessageId] = useState<string | null>(null);
  // Unread when it was opened: "2 NEW MESSAGES" stays where it was while reading.
  const [unreadAtOpen] = useState(conversation.unread);
  const [renderedIds] = useState(() => new Set(conversation.items.map((item) => item.id)));
  const person = conversation.personId ? PEOPLE[conversation.personId] : null;
  const isGroup = conversation.kind === 'group';
  const title = titleOf(conversation);

  // Opening reads it. Waits for the frame to start the sample account (its effect runs after
  // this one), so the read isn't undone by the start.
  const seed = useMessagesStore((state) => state.seed);
  useEffect(() => {
    if (seed) useMessagesStore.getState().open(conversation.id);
  }, [conversation.id, seed]);
  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  // The newest message is in view when the thread opens and whenever one arrives.
  const itemCount = conversation.items.length;
  const isFirstScroll = useRef(true);
  useLayoutEffect(() => {
    if (highlightId && isFirstScroll.current) {
      isFirstScroll.current = false;
      document
        .querySelector(`[data-message-id="${CSS.escape(highlightId)}"]`)
        ?.scrollIntoView?.({ block: 'center' });
      return;
    }
    const behavior = isFirstScroll.current ? 'instant' : 'smooth';
    isFirstScroll.current = false;
    if (isWide) {
      scrollRef.current?.scrollTo?.({ top: scrollRef.current.scrollHeight, behavior });
    } else {
      document.documentElement.scrollTo?.({ top: document.documentElement.scrollHeight, behavior });
    }
  }, [itemCount, highlightId, isWide]);

  const menu = (
    <ActionMenu
      label={t('thread.options')}
      title={title}
      items={actions.conversationMenu}
      onSelect={actions.onConversationAction}
      triggerClassName="size-11 rounded-full md:size-8 md:rounded-lg md:border md:border-line-strong md:bg-surface md:hover:bg-subtle"
    />
  );
  usePhonePageHeader({
    title,
    backHref: SHELL_ROUTES.messages,
    hasTabBar: false,
    trailing: isWide ? undefined : menu,
  });

  const deliver = (messageId: string) => {
    const { setStatus } = useMessagesStore.getState();
    timersRef.current.push(
      setTimeout(() => setStatus(conversation.id, messageId, 'delivered'), DELIVERED_AFTER_MS),
    );
    if (person?.isOnline) {
      timersRef.current.push(
        setTimeout(() => setStatus(conversation.id, messageId, 'seen'), SEEN_AFTER_MS),
      );
    }
  };

  const send = (text: string) => {
    const messageId = useMessagesStore
      .getState()
      .send(conversation.id, text, { isOffline: !isOnline });
    setDraft('');
    if (isOnline) deliver(messageId);
    composerRef.current?.focus();
  };

  const retry = (messageId: string) => {
    if (!isOnline) return;
    useMessagesStore.getState().setStatus(conversation.id, messageId, 'sent');
    deliver(messageId);
  };

  const answer = (
    item: Extract<ThreadItem, { kind: 'invite' }>,
    choice: 'confirmed' | 'declined',
  ) => {
    const time = clockTime();
    const note =
      choice === 'confirmed' ? t('notes.accepted', { time }) : t('notes.declined', { time });
    useMessagesStore.getState().answerInvite(conversation.id, item.id, choice, note);
    const name = person ? nameOf(person.id) : title;
    if (choice === 'confirmed') {
      notify.success({
        id: 'messages-invite',
        title: t('toasts.acceptedTitle'),
        description: t('toasts.acceptedBody', {
          title: item.invite.title,
          name,
          short: item.invite.short,
        }),
        dismissLabel: t('toastDismiss'),
      });
    } else {
      notify.success({
        id: 'messages-invite',
        title: t('toasts.declinedTitle'),
        description: t('toasts.declinedBody', { name }),
        dismissLabel: t('toastDismiss'),
      });
    }
  };

  const addToCalendar = (item: Extract<ThreadItem, { kind: 'invite' }>) => {
    useMessagesStore.getState().addToCalendar(conversation.id, item.id);
    notify.success({
      id: 'messages-calendar',
      title: t('toasts.calendarTitle'),
      description: t('toasts.calendarBody', { title: item.invite.title, short: item.invite.short }),
      dismissLabel: t('toastDismiss'),
    });
  };

  const messages = conversation.items.filter(isMessage);
  const firstNewId =
    unreadAtOpen > 0 ? messages.at(-Math.min(unreadAtOpen, messages.length))?.id : undefined;
  // "2 NEW MESSAGES" goes above the day they arrived on, when they start a new day.
  const firstNewIndex = conversation.items.findIndex((item) => item.id === firstNewId);
  const dividerBeforeId =
    conversation.items[firstNewIndex - 1]?.kind === 'date'
      ? conversation.items[firstNewIndex - 1]?.id
      : firstNewId;

  const renderMessage = (item: MessageItem, index: number) => {
    const previous = conversation.items[index - 1];
    const isContinued =
      previous !== undefined && isMessage(previous) && previous.from === item.from;
    const isMine = item.from === ME;
    const quote = textOf(item);
    const body =
      item.kind === 'text' ? (
        <TextBubble text={item.text} isMine={isMine} isFailed={item.status === 'failed'} />
      ) : item.kind === 'invite' ? (
        <InviteCard
          invite={item.invite}
          partnerFirstName={person?.firstName ?? ''}
          onAccept={() => answer(item, 'confirmed')}
          onDecline={() => answer(item, 'declined')}
          onAddToCalendar={() => addToCalendar(item)}
        />
      ) : (
        <ResourceCard title={item.title} detail={item.detail} />
      );
    return (
      <BubbleRow
        key={item.id}
        item={item}
        isGroup={isGroup}
        isContinued={isContinued}
        isHighlighted={item.id === highlightId}
        isNew={!renderedIds.has(item.id)}
        onRetry={() => retry(item.id)}
        onLongPress={isWide ? undefined : () => setPopupMessageId(item.id)}
        actions={
          <ActionMenu
            label={t('messageActions.open')}
            title={
              item.from === ME
                ? t('messageActions.titleMine')
                : t('messageActions.title', { name: nameOf(item.from) })
            }
            quote={quote}
            items={actions.messageMenu(item)}
            onSelect={(action) => actions.onMessageAction(item, action)}
            isPopupOpen={popupMessageId === item.id}
            onPopupOpenChange={(isOpen) => setPopupMessageId(isOpen ? item.id : null)}
            align={item.from === ME ? 'end' : 'start'}
            triggerClassName="size-7 rounded-full hover:bg-subtle max-md:hidden"
          />
        }
      >
        {body}
      </BubbleRow>
    );
  };

  const avatar = avatarOf(conversation);
  const isEmpty = conversation.items.length === 0;

  return (
    <section
      aria-label={t('thread.label', { name: title })}
      className="flex min-h-0 flex-1 flex-col md:min-w-0"
    >
      <ThreadHeader
        conversation={conversation}
        menu={isWide ? menu : null}
        onOpenGroupInfo={actions.openGroupInfo}
        leading={
          isGroup ? (
            <GroupAvatars conversation={conversation} size={28} />
          ) : (
            <Avatar initials={avatar.initials} tone={avatar.tone} size={40} />
          )
        }
      />

      <div
        ref={scrollRef}
        className={cn(
          'scrollbar-none flex flex-1 flex-col bg-canvas px-4 py-4 md:min-h-0 md:overflow-y-auto md:px-6',
        )}
      >
        {isEmpty && person ? (
          <NewPartnerIntro
            conversation={conversation}
            onStarter={(text) => {
              setDraft(text);
              composerRef.current?.focus();
            }}
          />
        ) : (
          <div
            // mt-auto, not justify-end: the oldest messages stay reachable by scrolling.
            className="mt-auto flex flex-col gap-2"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
          >
            {conversation.items.map((item, index) => {
              const divider =
                item.id === dividerBeforeId ? (
                  <NewMessagesDivider key={`new-${item.id}`} count={unreadAtOpen} />
                ) : null;
              if (item.kind === 'date') {
                return [
                  divider,
                  <DateDivider key={item.id} label={isWide ? item.label : item.shortLabel} />,
                ];
              }
              if (item.kind === 'system') return <SystemNote key={item.id} item={item} />;
              return [divider, renderMessage(item, index)];
            })}
            {conversation.typing && !conversation.isBlocked ? (
              <TypingIndicator personId={conversation.typing} />
            ) : null}
          </div>
        )}
      </div>

      {conversation.isBlocked && person ? (
        <ThreadBanner
          text={t('blockedBanner.body', { name: nameOf(person.id) })}
          action={t('blockedBanner.action')}
          onAction={actions.unblock}
          isFinal
        />
      ) : (
        <>
          {conversation.isArchived ? (
            <ThreadBanner
              text={t('archivedBanner.body')}
              action={t('archivedBanner.action')}
              onAction={actions.unarchive}
            />
          ) : null}
          {/* Phones: room for the pinned composer. */}
          <div
            aria-hidden
            className="h-[calc(64px+env(safe-area-inset-bottom))] shrink-0 md:hidden"
          />
          <Composer
            recipient={title}
            value={draft}
            onChange={setDraft}
            onSend={send}
            canInvite
            inputRef={composerRef}
          />
        </>
      )}
      {actions.dialogs}
    </section>
  );
}
