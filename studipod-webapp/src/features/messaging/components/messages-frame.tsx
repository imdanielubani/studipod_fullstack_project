'use client';

import { usePartnersListPrefetch } from '@/features/matching/hooks/use-partners-prefetch';
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PageNotFound } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { SessionsSync } from '@/features/sessions/components/sessions-sync';

import { messagesKeys } from '../hooks/use-messages';
import { useMessagesStore } from '../lib/messages-store';
import type { ConversationFilter } from '../lib/message-model';
import { conversationHref, ConversationList, type ListState } from './conversation-list';
import { StatePanel, ThreadSkeleton } from './messages-states';
import { MessagesSync } from './messages-sync';
import { NewMessageDialog } from './new-message-dialog';
import { ThreadView } from './thread-view';

/**
 * Messages (design 4:15). Tablet and desktop: one card with the conversation list (300px,
 * 360px on desktop) beside the open conversation; /messages opens the newest. Phones: the
 * list is the page, and a conversation opens full-screen at /messages/[id].
 * Lives in the layout, so the list keeps its filter, search and scroll while conversations
 * change. MessagesSync loads the conversations and the open one's messages from the API.
 */
export function MessagesFrame() {
  const t = useTranslations('Messages');
  const router = useRouter();
  const isWide = useMediaQuery(TABLET_UP);
  const params = useParams<{ conversationId?: string }>();
  const conversationId = params.conversationId ?? null;
  const queryClient = useQueryClient();

  const storeConversations = useMessagesStore((state) => state.conversations);
  const seed = useMessagesStore((state) => state.seed);
  const liveStatus = useMessagesStore((state) => state.liveStatus);
  // Nothing shows until the API's conversations have started loading.
  const conversations = seed === 'live' ? storeConversations : [];
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [query, setQuery] = useState('');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  // New message lists your partners: they start loading when its button is touched.
  const newMessageIntent = usePartnersListPrefetch();

  const shownState: ListState =
    seed !== 'live' || liveStatus === 'loading'
      ? 'loading'
      : liveStatus === 'error'
        ? 'error'
        : conversations.length === 0
          ? 'empty'
          : 'ready';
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
        useMessagesStore.getState().setLiveStatus('loading');
        void queryClient.invalidateQueries({ queryKey: messagesKeys.all });
      }}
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
    return <ThreadView key={selected.id} conversation={selected} highlightId={highlightId} />;
  })();

  const isThreadOnPhone = conversationId !== null;

  return (
    <div data-fill-height className="flex flex-1 flex-col md:min-h-0">
      <MessagesSync conversationId={selected?.id ?? null} />
      {/* Invitations in a thread are sessions: Sessions answers them. */}
      <SessionsSync />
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
