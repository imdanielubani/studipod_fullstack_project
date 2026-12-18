'use client';

import { usePartnersListPrefetch } from '@/features/matching/hooks/use-partners-prefetch';
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { PageNotFound } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { SessionsSync } from '@/features/sessions/components/sessions-sync';

import { messagesKeys } from '../hooks/use-messages';
import { useMessagesStore } from '../lib/messages-store';
import { withNewChat, withSharedPost } from '../lib/sample-feed-messages';
import {
  parsePreview,
  SAMPLE_CONVERSATIONS,
  withFailedMessage,
  withInvite,
  type ConversationFilter,
  type MessagesPreview,
} from '../lib/sample-messages';
import { conversationHref, ConversationList, type ListState } from './conversation-list';
import { StatePanel, ThreadSkeleton } from './messages-states';
import { isLiveMessages, MessagesSync } from './messages-sync';
import { NewMessageDialog } from './new-message-dialog';
import { ThreadView } from './thread-view';

/** The sample account each `?preview=` starts from. */
function conversationsFor(preview: MessagesPreview) {
  if (preview === 'empty') return [];
  if (preview === 'failed') return withFailedMessage(SAMPLE_CONVERSATIONS);
  if (preview === 'invite') return withInvite(SAMPLE_CONVERSATIONS);
  if (preview === 'sharedPost') return withSharedPost(SAMPLE_CONVERSATIONS);
  if (preview === 'newChat') return withNewChat(SAMPLE_CONVERSATIONS);
  return SAMPLE_CONVERSATIONS;
}

/** How long Try again shows the loading state before the conversations come back. */
const RETRY_MS = 900;

/**
 * Messages (design 4:15). Tablet and desktop: one card with the conversation list (300px,
 * 360px on desktop) beside the open conversation; /messages opens the newest. Phones: the
 * list is the page, and a conversation opens full-screen at /messages/[id].
 * Lives in the layout, so the list keeps its filter, search and scroll while conversations
 * change. With the API (no `?preview=`), MessagesSync loads the conversations and the
 * open one's messages; otherwise the sample account is kept in memory.
 */
export function MessagesFrame() {
  const t = useTranslations('Messages');
  const router = useRouter();
  const isWide = useMediaQuery(TABLET_UP);
  const params = useParams<{ conversationId?: string }>();
  const searchParams = useSearchParams();
  const preview = parsePreview(searchParams.get('preview') ?? undefined);
  const conversationId = params.conversationId ?? null;
  const isLive = isLiveMessages(preview);
  const queryClient = useQueryClient();

  const storeConversations = useMessagesStore((state) => state.conversations);
  const seed = useMessagesStore((state) => state.seed);
  const liveStatus = useMessagesStore((state) => state.liveStatus);
  // Until the store is started from this ?preview= (just after the first paint), show the
  // sample it will hold, so the server and first render already match the state.
  const conversations = isLive
    ? seed === 'live'
      ? storeConversations
      : []
    : seed === preview
      ? storeConversations
      : conversationsFor(preview);
  const [seededPreview, setSeededPreview] = useState<MessagesPreview | null>(null);
  const [listState, setListState] = useState<ListState | 'retrying'>('ready');
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [query, setQuery] = useState('');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  // New message lists your partners: they start loading when its button is touched.
  const newMessageIntent = usePartnersListPrefetch();

  // A ?preview= starts the sample account afresh in that state.
  if (seededPreview !== preview) {
    setSeededPreview(preview);
    setListState(preview === 'loading' ? 'loading' : preview === 'error' ? 'error' : 'ready');
  }
  useEffect(() => {
    if (isLive) return;
    // Coming back to Messages keeps what was written; another ?preview= starts afresh.
    if (useMessagesStore.getState().seed === preview) return;
    useMessagesStore.getState().reset(preview, conversationsFor(preview));
  }, [preview, isLive]);

  useEffect(() => {
    if (listState !== 'retrying') return undefined;
    const timer = setTimeout(() => setListState('ready'), RETRY_MS);
    return () => clearTimeout(timer);
  }, [listState]);

  const liveState: ListState =
    seed !== 'live' || liveStatus === 'loading'
      ? 'loading'
      : liveStatus === 'error'
        ? 'error'
        : conversations.length === 0
          ? 'empty'
          : 'ready';
  const shownState: ListState = isLive
    ? liveState
    : listState === 'retrying'
      ? 'loading'
      : listState === 'ready' && conversations.length === 0
        ? 'empty'
        : listState;
  const isReady = shownState === 'ready';

  // Only the chat in the address is open: closing it (its row again, or ×) leaves none.
  const selected = conversationId
    ? (conversations.find((entry) => entry.id === conversationId) ?? null)
    : null;
  const isUnknown = conversationId !== null && isReady && selected === null;

  const list = (
    <ConversationList
      state={shownState}
      conversations={conversations}
      selectedId={selected?.id ?? null}
      filter={filter}
      onFilterChange={setFilter}
      query={query}
      onQueryChange={setQuery}
      onOpenMatch={setHighlightId}
      onNewMessage={() => setIsNewOpen(true)}
      onRetry={() => {
        if (!isLive) {
          setListState('retrying');
          return;
        }
        useMessagesStore.getState().setLiveStatus('loading');
        void queryClient.invalidateQueries({ queryKey: messagesKeys.all });
      }}
      isLive={isLive}
    />
  );

  const thread = (() => {
    if (shownState === 'loading') return <ThreadSkeleton />;
    if (shownState === 'error') {
      return (
        <StatePanel
          icon="message"
          tone="neutral"
          title={t('error.threadTitle')}
          body={t('error.threadBody')}
          className="bg-canvas"
        />
      );
    }
    if (isUnknown) return <PageNotFound />;
    if (!selected) {
      const hasChats = conversations.length > 0;
      return (
        <StatePanel
          icon="message"
          tone="neutral"
          title={hasChats ? t('empty.chooseTitle') : t('empty.thread')}
          body={hasChats ? t('empty.chooseBody') : undefined}
          className="bg-canvas"
        />
      );
    }
    return (
      <ThreadView
        key={selected.id}
        conversation={selected}
        highlightId={highlightId}
        isLive={isLive}
      />
    );
  })();

  const isThreadOnPhone = conversationId !== null;

  return (
    <div data-fill-height className="flex flex-1 flex-col md:min-h-0">
      {isLive ? (
        <>
          <MessagesSync conversationId={selected?.id ?? null} />
          {/* Invitations in a thread are sessions: Sessions answers them. */}
          <SessionsSync />
        </>
      ) : null}
      <div
        className={cn(
          'flex flex-1 flex-col md:min-h-0 md:flex-row md:overflow-clip md:rounded-2xl md:border md:border-line md:bg-surface',
          'animate-enter',
          isThreadOnPhone && 'max-md:-m-4',
        )}
      >
        <div
          className={cn(
            'flex min-h-0 flex-col md:w-[300px] md:shrink-0 md:border-r md:border-line lg:w-[360px]',
            isThreadOnPhone ? 'max-md:hidden' : 'flex-1 md:flex-none',
          )}
        >
          {/* Phones show one pane at a time; the server draws both and CSS picks. */}
          {isWide || !isThreadOnPhone ? list : null}
        </div>
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-1 flex-col',
            isThreadOnPhone ? 'max-md:flex' : 'max-md:hidden',
          )}
        >
          {isWide || isThreadOnPhone ? thread : null}
        </div>
      </div>

      {/* Phones: room under the list, so New message never covers the last conversation. */}
      {isThreadOnPhone || !isReady ? null : (
        <div aria-hidden data-new-message-room className="h-16 shrink-0 md:hidden" />
      )}

      {/* Phones: New message floats above the tab bar. */}
      {isThreadOnPhone || !isReady ? null : (
        <button
          {...newMessageIntent}
          type="button"
          onClick={() => setIsNewOpen(true)}
          aria-label={t('newMessage')}
          className={cn(
            'fixed right-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-20 grid size-14 animate-pop cursor-pointer place-items-center rounded-full bg-action-primary text-on-brand shadow-elevation-lg md:hidden',
            'transition-[background-color,transform] duration-150 ease-out active:scale-95',
            'focus-visible:shadow-focus focus-visible:outline-none',
          )}
        >
          <ShellIcon name="plus" size={24} />
        </button>
      )}

      <NewMessageDialog
        open={isNewOpen}
        conversations={conversations}
        isLive={isLive}
        onCancel={() => setIsNewOpen(false)}
        onStart={(id) => {
          setIsNewOpen(false);
          setHighlightId(null);
          setQuery('');
          router.push(conversationHref(id));
        }}
      />
    </div>
  );
}
