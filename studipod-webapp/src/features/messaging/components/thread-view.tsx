'use client';

import { useNow, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { newSessionHref, SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { ACCOUNT_STANDING_HREF } from '@/features/moderation/lib/standing-routes';

import { useFindMessage } from '../hooks/use-find-message';
import { useLiveMessages } from '../hooks/use-live-messages';
import { useTypingSignal } from '../hooks/use-typing-signal';
import { LoadOlder } from './load-older';
import type { MessagesProblem } from '../hooks/use-messages';
import { buildThread, invitesWith } from '../lib/message-mapper';
import { useMessagesStore } from '../lib/messages-store';
import {
  avatarOf,
  clockTime,
  isMessage,
  ME,
  personOf,
  titleOf,
  type Conversation,
  type MessageItem,
  type QuotedItem,
  type ThreadItem,
} from '../lib/sample-messages';
import { ActionMenu } from './action-menu';
import { AttachmentView } from './attachment-views';
import { Composer, type ComposerContext } from './composer';
import { releaseFile, type PickedFile } from './composer-file';
import { textOf, useConversationActions } from './conversation-actions';
import { GroupAvatars } from './group-info-dialog';
import { InviteCard } from './invite-card';
import { RequestBar, RequestDraftIntro } from './request-parts';
import { useProblemText } from './send-problems';
import { NewPartnerIntro, ThreadBanner, ThreadHeader } from './thread-parts';
import {
  BubbleRow,
  DateDivider,
  NewMessagesDivider,
  ReactionChips,
  ReplyQuote,
  ResourceCard,
  nameOf,
  SystemNote,
  TextBubble,
  TypingIndicator,
} from './thread-items';

/** How long a message stays ringed after its reply's quote was chosen. */
const FOCUS_RING_MS = 1600;

/** How long the sample takes to say Delivered, then Seen, after a message is sent. */
const DELIVERED_AFTER_MS = 700;
const SEEN_AFTER_MS = 1800;

type ThreadViewProps = {
  conversation: Conversation;
  /** A search result chosen in the list: that message is ringed and scrolled to. */
  highlightId: string | null;
  /** The conversation comes from the API (see MessagesSync); false shows the sample. */
  isLive?: boolean;
};

const EMPTY_SESSIONS: never[] = [];

/**
 * One conversation (design "Messages / thread"): who it's with, the messages by day, and the
 * composer. Tablet and desktop: the right pane, its messages scrolling inside. Phones: a full
 * screen under the top bar (Back, the name, ⋯), the composer pinned to the bottom.
 */
export function ThreadView({ conversation: stored, highlightId, isLive = false }: ThreadViewProps) {
  const t = useTranslations('Messages');
  const live = useLiveMessages();
  const restriction = useMessagesStore((state) => state.restriction);
  const overview = useSessionsStore((state) => state.overview);
  const inCalendar = useSessionsStore((state) => state.inCalendar);
  // Live threads are drawn from the messages plus the session invitations with this
  // partner (group chats have none), with a divider for each day.
  const conversation = useMemo(() => {
    if (!isLive) return stored;
    const words = { today: t('days.today'), yesterday: t('days.yesterday') };
    if (!stored.personId) return { ...stored, items: buildThread(stored.items, [], words) };
    const sessions = overview
      ? [...overview.incoming, ...overview.sent, ...overview.upcoming, ...overview.history]
      : EMPTY_SESSIONS;
    const invites = invitesWith(sessions, stored.personId, {
      inCalendar,
      partnerName: personOf(stored.personId).name,
    });
    return { ...stored, items: buildThread(stored.items, invites, words) };
  }, [isLive, stored, overview, inCalendar, t]);
  const isWide = useMediaQuery(TABLET_UP);
  const isOnline = useOnlineStatus();
  // Edit lasts 15 minutes and delete for everyone 24 hours: the menus follow the clock.
  const now = useNow({ updateInterval: 30_000 }).getTime();
  const isGroupThread = stored.kind === 'group';
  const canWrite = !stored.isBlocked && (!isLive || (!stored.cantMessage && !restriction));
  // A message request's one message is words only; files come once it's accepted. The
  // sample's group chat is words only too.
  const canAttach = canWrite && !(isGroupThread && !isLive) && !stored.request;
  const receivedRequest = isLive && stored.request?.fromMe === false;
  const router = useRouter();
  const problemTextOf = useProblemText();
  const [isAnswering, setIsAnswering] = useState(false);
  const [file, setFileState] = useState<PickedFile | null>(null);
  const fileRef = useRef<PickedFile | null>(null);
  /** The chosen file; its preview is let go when it changes, is sent, or the thread closes. */
  const setFile = useCallback((next: PickedFile | null) => {
    releaseFile(fileRef.current);
    fileRef.current = next;
    setFileState(next);
  }, []);
  useEffect(() => () => releaseFile(fileRef.current), []);
  const [replyTo, setReplyTo] = useState<QuotedItem | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  /** What was being written before an edit started: it comes back afterwards. */
  const draftBeforeEdit = useRef('');
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const actions = useConversationActions(conversation, isLive, {
    canWrite,
    now,
    onReply: (item) => {
      if (editing) stopEditing();
      setReplyTo({
        id: item.id,
        from: item.from,
        text: textOf(item),
        ...(item.kind === 'text' && item.attachment
          ? { attachment: { kind: item.attachment.kind, name: item.attachment.name } }
          : {}),
      });
      composerRef.current?.focus();
    },
    onEdit: (item) => {
      if (!editing) draftBeforeEdit.current = draft;
      setReplyTo(null);
      setEditing({ id: item.id, text: item.text });
      setDraftState(item.text);
      composerRef.current?.focus();
    },
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [draft, setDraftState] = useState('');
  const [popupMessageId, setPopupMessageId] = useState<string | null>(null);
  // Unread when it was opened: "2 NEW MESSAGES" stays where it was while reading.
  const [unreadAtOpen] = useState(conversation.unread);
  const [renderedIds] = useState(() => new Set(conversation.items.map((item) => item.id)));
  const person = conversation.personId ? personOf(conversation.personId) : null;
  const isGroup = conversation.kind === 'group';
  const signalTyping = useTypingSignal(
    conversation.id,
    isLive && !isGroup && !conversation.isBlocked && !stored.cantMessage && !restriction,
  );
  const setDraft = useCallback(
    (text: string) => {
      setDraftState(text);
      signalTyping(text);
    },
    [signalTyping],
  );
  const title = titleOf(conversation);
  const stopEditing = () => {
    setEditing(null);
    setDraftState(draftBeforeEdit.current);
    draftBeforeEdit.current = '';
  };
  // A reply to a message that was deleted or removed meanwhile can't be sent: it goes.
  const quotedNow = replyTo ? conversation.items.find((item) => item.id === replyTo.id) : undefined;
  const activeReply =
    replyTo &&
    quotedNow?.kind === 'text' &&
    quotedNow.isDeleted !== true &&
    quotedNow.isRemoved !== true
      ? replyTo
      : null;

  // Opening reads it. Waits for the frame to start the sample account (its effect runs after
  // this one), so the read isn't undone by the start.
  const seed = useMessagesStore((state) => state.seed);
  const hasUnread = conversation.unread > 0 || conversation.isMarkedUnread;
  useEffect(() => {
    if (!seed) return;
    if (isLive) {
      // New messages that arrive while it's open are read too.
      if (hasUnread) void live.read(conversation.id);
      return;
    }
    useMessagesStore.getState().open(conversation.id);
  }, [conversation.id, seed, isLive, hasUnread, live]);
  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  // The newest message is in view when the thread opens and whenever one arrives (older
  // messages loaded above keep their place instead: see LoadOlder). A search result is
  // scrolled to once it shows, after older pages load if it is further back.
  // A reply's quote scrolls to the message it quotes, loading older pages if needed.
  const lastItemId = conversation.items.at(-1)?.id;
  const isFirstScroll = useRef(true);
  const scrolledTo = useRef<string | null>(null);
  const [jumpId, setJumpId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const targetId = jumpId ?? highlightId;
  const isMatchShown = useFindMessage(stored, targetId, live, isLive);
  useEffect(() => {
    if (!focusId) return undefined;
    const timer = setTimeout(() => setFocusId(null), FOCUS_RING_MS);
    return () => clearTimeout(timer);
  }, [focusId]);
  const jumpTo = (messageId: string) => {
    scrolledTo.current = null;
    setJumpId(messageId);
    setFocusId(messageId);
    if (conversation.items.some((item) => item.id === messageId)) {
      scrolledTo.current = messageId;
      document
        .querySelector(`[data-message-id="${CSS.escape(messageId)}"]`)
        ?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    }
  };
  useLayoutEffect(() => {
    if (targetId && isMatchShown && scrolledTo.current !== targetId) {
      scrolledTo.current = targetId;
      isFirstScroll.current = false;
      document
        .querySelector(`[data-message-id="${CSS.escape(targetId)}"]`)
        ?.scrollIntoView?.({ block: 'center' });
      return;
    }
    if (targetId && scrolledTo.current !== targetId && !isFirstScroll.current) return;
    const behavior = isFirstScroll.current ? 'instant' : 'smooth';
    isFirstScroll.current = false;
    if (isWide) {
      scrollRef.current?.scrollTo?.({ top: scrollRef.current.scrollHeight, behavior });
    } else {
      document.documentElement.scrollTo?.({ top: document.documentElement.scrollHeight, behavior });
    }
  }, [lastItemId, targetId, isMatchShown, isWide]);

  const getScroller = useCallback(
    () => (isWide ? scrollRef.current : document.documentElement),
    [isWide],
  );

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

  const explain = (problem: MessagesProblem | null) => {
    if (!problem) return;
    const name = person?.name ?? title;
    const body = problem.kind === 'restricted' ? null : problemTextOf(problem, name);
    notify.error({
      id: 'messages-send',
      title:
        problem.kind === 'restricted' ? t('toasts.restrictedTitle') : t('toasts.sendFailedTitle'),
      description:
        body ??
        t('toasts.restrictedBody', {
          date: problem.kind === 'restricted' && problem.until ? longDate(problem.until) : '',
        }),
      dismissLabel: t('toastDismiss'),
    });
  };

  /** Saves an edit: the new text shows at once; a refusal puts the old one back and says why. */
  const saveEdit = (target: { id: string; text: string }, text: string) => {
    stopEditing();
    composerRef.current?.focus();
    if (text === target.text) return;
    if (isLive) {
      void live.edit(conversation.id, target.id, text).then(actions.changeFailed);
      return;
    }
    useMessagesStore.getState().editMessage(conversation.id, target.id, text);
  };

  const send = (text: string) => {
    if (editing) {
      saveEdit(editing, text);
      return;
    }
    const quoted = activeReply ?? undefined;
    const sentFile = canAttach && file ? file.file : undefined;
    setReplyTo(null);
    setFile(null);
    setDraft('');
    composerRef.current?.focus();
    if (isLive) {
      // Writing in an archived conversation brings it back to All, as the banner says.
      if (stored.isArchived) void live.update(conversation.id, { isArchived: false });
      void live.send(conversation.id, text, !isOnline, quoted, sentFile).then(explain);
      return;
    }
    const messageId = useMessagesStore.getState().send(conversation.id, text, {
      isOffline: !isOnline,
      ...(quoted ? { replyTo: quoted } : {}),
      ...(sentFile ? { file: sentFile } : {}),
    });
    if (isOnline) deliver(messageId);
  };

  const composerContext: ComposerContext | null = editing
    ? {
        kind: 'edit',
        title: t('composer.editing'),
        text: editing.text,
        onCancel: () => {
          stopEditing();
          composerRef.current?.focus();
        },
      }
    : activeReply
      ? {
          kind: 'reply',
          title: t('composer.replyingTo', {
            name: activeReply.from === ME ? t('reply.you') : nameOf(activeReply.from),
          }),
          text:
            activeReply.text ||
            (activeReply.attachment?.kind === 'image'
              ? t('reply.photo')
              : activeReply.attachment
                ? t('reply.pdf', { name: activeReply.attachment.name })
                : ''),
          onCancel: () => {
            setReplyTo(null);
            composerRef.current?.focus();
          },
        }
      : null;

  /** Accept or delete a message request you received; deleting goes back to the list. */
  const acceptRequest = async () => {
    setIsAnswering(true);
    const problem = await live.accept(conversation.id);
    setIsAnswering(false);
    const name = person?.name ?? title;
    if (problem) {
      notify.error({
        id: 'messages-request',
        title: t('toasts.actionFailedTitle'),
        description:
          problem.kind === 'noRequest' ? t('toasts.requestGoneBody') : t('toasts.actionFailedBody'),
        dismissLabel: t('toastDismiss'),
      });
      return;
    }
    notify.success({
      id: 'messages-request',
      title: t('toasts.requestAcceptedTitle'),
      description: t('toasts.requestAcceptedBody', { name }),
      dismissLabel: t('toastDismiss'),
    });
    composerRef.current?.focus();
  };
  const deleteRequest = async (alsoBlock: boolean) => {
    setIsAnswering(true);
    const problem = await live.decline(conversation.id, alsoBlock);
    setIsAnswering(false);
    const name = person?.name ?? title;
    if (problem && problem.kind !== 'noRequest') {
      notify.error({
        id: 'messages-request',
        title: t('toasts.actionFailedTitle'),
        description: t('toasts.actionFailedBody'),
        dismissLabel: t('toastDismiss'),
      });
      return;
    }
    notify.success({
      id: 'messages-request',
      title: problem ? t('toasts.actionFailedTitle') : t('toasts.requestDeletedTitle'),
      description: problem
        ? t('toasts.requestGoneBody')
        : alsoBlock
          ? t('toasts.requestBlockedBody', { name })
          : t('toasts.requestDeletedBody', { name }),
      dismissLabel: t('toastDismiss'),
    });
    if (!problem) router.push(SHELL_ROUTES.messages);
  };

  const retry = (messageId: string) => {
    if (!isOnline) return;
    if (isLive) {
      void live.retry(conversation.id, messageId).then(explain);
      return;
    }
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
    if (isLive && item.sessionId) {
      // The invitation is a session: Sessions sends the answer and updates every screen.
      const sessions = useSessionsStore.getState();
      if (choice === 'confirmed') sessions.acceptRequest(item.sessionId);
      else sessions.declineRequest(item.sessionId);
      useMessagesStore
        .getState()
        .addNote(conversation.id, note, choice === 'confirmed' ? 'success' : 'neutral');
    } else {
      useMessagesStore.getState().answerInvite(conversation.id, item.id, choice, note);
    }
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
    if (isLive && item.sessionId) useSessionsStore.getState().addToCalendar(item.sessionId);
    else useMessagesStore.getState().addToCalendar(conversation.id, item.id);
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
    const isGone = item.kind === 'text' && (item.isRemoved === true || item.isDeleted === true);
    const goneText =
      item.kind === 'text' && item.isRemoved
        ? t('thread.removed')
        : isMine
          ? t('thread.deletedMine')
          : t('thread.deleted');
    const replyTo = item.kind === 'text' && !isGone ? item.replyTo : undefined;
    const body =
      item.kind === 'text' ? (
        <TextBubble
          text={isGone ? goneText : item.text}
          isMine={isMine}
          isFailed={item.status === 'failed'}
          isRemoved={isGone}
          isPhoto={item.attachment?.kind === 'image'}
          file={
            item.attachment ? (
              <AttachmentView
                attachment={item.attachment}
                isOnBrand={isMine && item.status !== 'failed'}
                isPending={item.isPending === true}
              />
            ) : undefined
          }
          quote={
            replyTo ? (
              <ReplyQuote
                quote={replyTo}
                isOnBrand={isMine && item.status !== 'failed'}
                onOpen={() => jumpTo(replyTo.id)}
              />
            ) : undefined
          }
        />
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
        isFocused={item.id === focusId}
        isNew={!renderedIds.has(item.id)}
        reactions={
          item.kind === 'text' && !isGone && item.reactions && item.reactions.length > 0 ? (
            <ReactionChips
              reactions={item.reactions}
              isMine={isMine}
              onToggle={canWrite ? (emoji) => actions.toggleReaction(item, emoji) : undefined}
            />
          ) : undefined
        }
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
            reactions={actions.reactionPicker(item)}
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
  const isLoading = isLive && !stored.isLoaded && !stored.isNewPartner;
  // Why nothing new can be sent here (live only), after a block you made yourself.
  const restrictedUntil =
    isLive && (stored.cantMessage === 'restricted' || restriction)
      ? (restriction?.until ?? null)
      : null;
  const closedNote =
    isLive && stored.cantMessage === 'groupSuspended' && !restriction
      ? t('cantMessage.groupSuspended')
      : isLive && !conversation.isBlocked && person
        ? stored.cantMessage === 'notConnected'
          ? t('cantMessage.notConnected', { name: person.name })
          : stored.cantMessage === 'unavailable'
            ? t('cantMessage.unavailable', { name: person.name })
            : stored.cantMessage === 'requestPending' && stored.request?.fromMe
              ? t('cantMessage.requestSent', { firstName: person.firstName })
              : null
        : null;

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
        {isLoading ? (
          <p role="status" className="m-auto animate-fade-in text-body-sm text-fg-tertiary">
            {t('thread.loadingMessages')}
          </p>
        ) : isEmpty && person && stored.request?.fromMe ? (
          <RequestDraftIntro person={person} />
        ) : isEmpty && person ? (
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
            {isLive && stored.hasOlder ? (
              <LoadOlder
                firstItemId={conversation.items[0]?.id}
                getScroller={getScroller}
                onLoad={() => live.loadOlder(conversation.id)}
              />
            ) : null}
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
      ) : receivedRequest && person && !restriction ? (
        <>
          {/* Phones: room for the pinned request bar. */}
          <div
            aria-hidden
            className="h-[calc(132px+env(safe-area-inset-bottom))] shrink-0 md:hidden"
          />
          <RequestBar
            person={person}
            isBusy={isAnswering}
            onAccept={() => void acceptRequest()}
            onDelete={(alsoBlock) => void deleteRequest(alsoBlock)}
          />
        </>
      ) : closedNote ? (
        <>
          {/* Phones: room for the pinned note. */}
          <div
            aria-hidden
            className="h-[calc(72px+env(safe-area-inset-bottom))] shrink-0 md:hidden"
          />
          <ThreadBanner text={closedNote} isFinal />
        </>
      ) : restrictedUntil !== null || (isLive && stored.cantMessage === 'restricted') ? (
        <>
          <div
            aria-hidden
            className="h-[calc(112px+env(safe-area-inset-bottom))] shrink-0 md:hidden"
          />
          <RestrictionNote until={restrictedUntil} />
        </>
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
            onChange={editing ? setDraftState : setDraft}
            onSend={send}
            inviteHref={
              stored.request || (isLive && isGroupThread) ? null : newSessionHref(stored.personId)
            }
            inputRef={composerRef}
            context={composerContext}
            file={canAttach ? file : null}
            onFileChange={setFile}
            canAttach={canAttach}
          />
        </>
      )}
      {actions.dialogs}
    </section>
  );
}

/** "Friday 19 December": restriction ends. */
function longDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(iso));
}

/** Where the composer was: sending is paused by a moderation decision until a date. */
function RestrictionNote({ until }: { until: string | null }) {
  const t = useTranslations('Messages.restriction');
  return (
    <div
      role="status"
      className={cn(
        'flex animate-fade-in items-start gap-3 border-t border-line bg-warning-bg px-4 py-3 md:px-5',
        'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:pb-[calc(12px+env(safe-area-inset-bottom))]',
      )}
    >
      <ShellIcon name="clock" size={18} className="mt-0.5 shrink-0 text-warning-fg" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-sm font-medium text-fg">{t('title')}</p>
        <p className="text-body-sm text-fg-secondary">
          {t('body', { date: until ? longDate(until) : '' })}
        </p>
      </div>
      <Link
        href={ACCOUNT_STANDING_HREF}
        className="shrink-0 rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('action')}
      </Link>
    </div>
  );
}
