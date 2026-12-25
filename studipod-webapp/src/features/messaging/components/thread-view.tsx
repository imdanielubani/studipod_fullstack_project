'use client';

import { useNow, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { notify } from '@/components/ui/toast';
import { newSessionHref, SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard, TOUCH_SCREEN_QUERY } from '@/lib/utilities/focus';

import { useSessionsStore } from '@/features/sessions/lib/sessions-store';

import { useFindMessage } from '../hooks/use-find-message';
import { useLiveMessages } from '../hooks/use-live-messages';
import type { MessageMention } from '../api';
import { useMentionCandidates } from '../hooks/use-mention-candidates';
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
  presenceOf,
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
import { ConversationStartIntro, TextBodyWithPost } from './feed-chat-parts';
import { InviteCard } from './invite-card';
import { PresenceAvatar } from './presence-avatar';
import { RequestBar, RequestDraftIntro } from './request-parts';
import { useProblemText } from './send-problems';
import {
  longDate,
  NewPartnerIntro,
  RestrictionNote,
  ThreadBanner,
  ThreadHeader,
} from './thread-parts';
import {
  BlockedMessageRow,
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
import { formatDatesInText } from '@/lib/utilities/date-text';

/** Smooth scrolling, unless the person asked for reduced motion. */
function scrollBehavior(): ScrollBehavior {
  const isReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  return isReduced ? 'instant' : 'smooth';
}

/** Phones: this close to the end of the thread counts as reading the newest messages. */
const NEAR_END_PX = 80;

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
  // Touch screens hold a message for its actions at every width (no hover shows its ⋯).
  const isTouch = useMediaQuery(TOUCH_SCREEN_QUERY);
  const isOnline = useOnlineStatus();
  // Edit lasts 15 minutes and delete for everyone 24 hours: the menus follow the clock.
  const now = useNow({ updateInterval: 30_000 }).getTime();
  const isGroupThread = stored.kind === 'group';
  const canWrite = !stored.isBlocked && (!isLive || (!stored.cantMessage && !restriction));
  // A message request's one message is words only; files come once it's accepted. The
  // sample's group chat is words only too.
  const canAttach = canWrite && !(isGroupThread && !isLive) && !stored.request;
  const mentionCandidates = useMentionCandidates(stored, isLive);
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
      focusWithoutKeyboard(composerRef.current);
    },
    onEdit: (item) => {
      if (!editing) draftBeforeEdit.current = draft;
      setReplyTo(null);
      setEditing({ id: item.id, text: item.text });
      setDraftState(item.text);
      focusWithoutKeyboard(composerRef.current);
    },
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [draft, setDraftState] = useState('');
  const [popupMessageId, setPopupMessageId] = useState<string | null>(null);
  // Unread when it was opened: "2 NEW MESSAGES" stays where it was while reading.
  const [unreadAtOpen] = useState(conversation.unread);
  const [firstNewId, setFirstNewId] = useState<string | null | undefined>(undefined);
  const [renderedIds] = useState(() => new Set(conversation.items.map((item) => item.id)));
  // Messages from people you blocked that you chose to show, for as long as this view lasts.
  const [shownBlocked, setShownBlocked] = useState<ReadonlySet<string>>(() => new Set());
  const isCollapsed = (item: ThreadItem) =>
    item.kind === 'text' && item.isFromBlocked === true && !shownBlocked.has(item.id);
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
  // Opening reads it, marked unread or not; while open, only new messages are read. Mark as
  // unread from this conversation's ⋯ stays until it is opened again.
  const hasNewMessages = conversation.unread > 0;
  const readOnOpen = useRef<string | null>(null);
  useEffect(() => {
    if (!seed) return;
    const isOpening = readOnOpen.current !== conversation.id;
    readOnOpen.current = conversation.id;
    if (isLive) {
      const current = useMessagesStore
        .getState()
        .conversations.find((entry) => entry.id === conversation.id);
      const isUnread = (current?.unread ?? 0) > 0 || (isOpening && current?.isMarkedUnread);
      if (isUnread) void live.read(conversation.id);
      return;
    }
    if (isOpening) useMessagesStore.getState().open(conversation.id);
  }, [conversation.id, seed, isLive, hasNewMessages, live]);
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
        ?.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() });
    }
  };
  // What the thread was last scrolled to the bottom for: only a new last message (or another
  // scroller after a resize) scrolls there again, not a jump to a quote or a search match.
  const scrolledForNewest = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (targetId && isMatchShown && scrolledTo.current !== targetId) {
      scrolledTo.current = targetId;
      scrolledForNewest.current = `${lastItemId ?? ''}|${isWide}`;
      isFirstScroll.current = false;
      document
        .querySelector(`[data-message-id="${CSS.escape(targetId)}"]`)
        ?.scrollIntoView?.({ block: 'center' });
      return;
    }
    if (targetId && scrolledTo.current !== targetId && !isFirstScroll.current) return;
    const newest = `${lastItemId ?? ''}|${isWide}`;
    if (!isFirstScroll.current && scrolledForNewest.current === newest) return;
    scrolledForNewest.current = newest;
    const behavior = isFirstScroll.current ? 'instant' : scrollBehavior();
    isFirstScroll.current = false;
    if (isWide) {
      scrollRef.current?.scrollTo?.({ top: scrollRef.current.scrollHeight, behavior });
    } else {
      document.documentElement.scrollTo?.({ top: document.documentElement.scrollHeight, behavior });
    }
  }, [lastItemId, targetId, isMatchShown, isWide]);

  // Phones pin the composer over the page: the thread keeps room for all of it, so a reply
  // bar, a file or more lines never cover the newest messages. On every screen, newest
  // messages that were in view stay in view as the composer grows.
  const [composerHeight, setComposerHeight] = useState<number | null>(null);
  const lastComposerHeight = useRef<number | null>(null);
  const keepsNewest = useRef<HTMLElement | null>(null);
  const onComposerHeight = useCallback((height: number) => {
    const grew = Math.max(0, height - (lastComposerHeight.current ?? height));
    lastComposerHeight.current = height;
    const pane = scrollRef.current;
    // Tablet and desktop scroll the thread's pane (already shorter by now); phones the page.
    const scroller =
      pane && getComputedStyle(pane).overflowY === 'auto' ? pane : document.documentElement;
    const fromEnd = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    const shown = scroller === pane ? fromEnd - grew : fromEnd;
    keepsNewest.current = shown <= NEAR_END_PX ? scroller : null;
    setComposerHeight(height);
  }, []);
  useLayoutEffect(() => {
    const scroller = keepsNewest.current;
    if (!scroller) return;
    keepsNewest.current = null;
    scroller.scrollTo?.({ top: scroller.scrollHeight });
  }, [composerHeight]);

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
    onTitleClick: isGroup ? actions.openGroupInfo : undefined,
    titleIntent: isGroup ? actions.groupInfoIntent : undefined,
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
    focusWithoutKeyboard(composerRef.current);
    if (text === target.text) return;
    if (isLive) {
      void live.edit(conversation.id, target.id, text).then(actions.changeFailed);
      return;
    }
    useMessagesStore.getState().editMessage(conversation.id, target.id, text);
  };

  const send = (text: string, mentions: readonly MessageMention[] = []) => {
    if (editing) {
      saveEdit(editing, text);
      return;
    }
    const quoted = activeReply ?? undefined;
    const sentFile = canAttach && file ? file.file : undefined;
    setReplyTo(null);
    setFile(null);
    setDraft('');
    focusWithoutKeyboard(composerRef.current);
    if (isLive) {
      // Writing in an archived conversation brings it back to All, as the banner says.
      // If that fails, the list loads again and shows it archived; the message still sends.
      if (stored.isArchived) {
        live.update(conversation.id, { isArchived: false }).catch(() => undefined);
      }
      void live.send(conversation.id, text, !isOnline, quoted, sentFile, mentions).then(explain);
      return;
    }
    const messageId = useMessagesStore.getState().send(conversation.id, text, {
      isOffline: !isOnline,
      ...(quoted ? { replyTo: quoted } : {}),
      ...(sentFile ? { file: sentFile } : {}),
      ...(mentions.length > 0 && !sentFile ? { mentions } : {}),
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
          focusWithoutKeyboard(composerRef.current);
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
            focusWithoutKeyboard(composerRef.current);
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
    focusWithoutKeyboard(composerRef.current);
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
          short: formatDatesInText(item.invite.short),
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
      description: t('toasts.calendarBody', {
        title: item.invite.title,
        short: formatDatesInText(item.invite.short),
      }),
      dismissLabel: t('toastDismiss'),
    });
  };

  const messages = conversation.items.filter(isMessage);
  // The first unread message is chosen once the thread's messages have loaded (live threads
  // show their session invitations before that), so the divider stays put while you write
  // and new messages arrive.
  const hasLoaded = !isLive || stored.isLoaded === true;
  if (firstNewId === undefined && unreadAtOpen > 0 && hasLoaded && messages.length > 0) {
    setFirstNewId(messages.at(-Math.min(unreadAtOpen, messages.length))?.id ?? null);
  }
  // "2 NEW MESSAGES" goes above the day they arrived on, when they start a new day.
  const firstNewIndex = conversation.items.findIndex((item) => item.id === firstNewId);
  const dividerBeforeId =
    conversation.items[firstNewIndex - 1]?.kind === 'date'
      ? conversation.items[firstNewIndex - 1]?.id
      : firstNewId;

  const renderMessage = (item: MessageItem, index: number) => {
    const previous = conversation.items[index - 1];
    const isContinued =
      previous !== undefined &&
      isMessage(previous) &&
      previous.from === item.from &&
      !isCollapsed(previous);
    if (isCollapsed(item)) {
      return (
        <BlockedMessageRow
          key={item.id}
          item={item}
          isNew={!renderedIds.has(item.id)}
          onShow={() => setShownBlocked((shown) => new Set([...shown, item.id]))}
        />
      );
    }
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
        <TextBodyWithPost
          post={isGone ? undefined : item.sharedPost}
          profile={isGone ? undefined : item.sharedProfile}
          story={isGone ? undefined : item.story}
          text={item.text}
          isMine={isMine}
          showsBubble={Boolean(item.text || item.attachment || replyTo || item.status === 'failed')}
        >
          <TextBubble
            text={isGone ? goneText : item.text}
            isMine={isMine}
            isFailed={item.status === 'failed'}
            isRemoved={isGone}
            mentions={isGone ? undefined : item.mentions}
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
        </TextBodyWithPost>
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
        isNew={!renderedIds.has(item.id) || shownBlocked.has(item.id)}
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
        onLongPress={isWide && !isTouch ? undefined : () => setPopupMessageId(item.id)}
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
        onOpenGroupInfo={actions.openGroupInfo}
        groupInfoIntent={actions.groupInfoIntent}
        menu={isWide ? menu : null}
        leading={
          isGroup ? (
            <GroupAvatars conversation={conversation} size={28} />
          ) : (
            <PresenceAvatar
              initials={avatar.initials}
              tone={avatar.tone}
              photoUrl={avatar.photoUrl}
              size={40}
              presence={presenceOf(conversation)}
            />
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
        ) : isEmpty && person && conversation.isFreshChat ? (
          <ConversationStartIntro personId={person.id} />
        ) : isEmpty && person ? (
          <NewPartnerIntro
            conversation={conversation}
            onStarter={(text) => {
              setDraft(text);
              focusWithoutKeyboard(composerRef.current);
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
          {/* Phones: room for the pinned composer, as tall as it is now. */}
          <div
            aria-hidden
            data-composer-room
            style={composerHeight === null ? undefined : { height: composerHeight }}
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
            onHeightChange={onComposerHeight}
            mentionCandidates={mentionCandidates}
          />
        </>
      )}
      {actions.dialogs}
    </section>
  );
}
