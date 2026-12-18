'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import type { Route } from 'next';

import { useMessageSearch } from '../hooks/use-message-search';
import { listTimeOf } from '../lib/message-mapper';
import {
  avatarOf,
  ME,
  presenceOf,
  searchMessages,
  titleOf,
  type Conversation,
} from '../lib/sample-messages';
import { PresenceAvatar } from './presence-avatar';
import { OVERLINE } from './thread-items';

/** One message found, from the sample's loaded messages or from the API's search. */
type Match = {
  key: string;
  conversation: Conversation;
  messageId: string;
  isMine: boolean;
  text: string;
  time: string;
};

type SearchResultsProps = {
  conversations: readonly Conversation[];
  query: string;
  onOpenMatch: (messageId: string | null) => void;
  /** Live Messages search every message through the API; the sample searches what it holds. */
  isLive: boolean;
  /** Draws a conversation found by its name (the list's own row). */
  renderConversation: (conversation: Conversation) => ReactNode;
};

const conversationHref = (id: string) => `${SHELL_ROUTES.messages}/${id}` as Route;

/** Bold where the words match ("You: Perfect, I'll bring **anticoag**ulant questions."). */
function Highlighted({ text, query }: { text: string; query: string }) {
  const needle = query.trim().toLocaleLowerCase();
  const at = text.toLocaleLowerCase().indexOf(needle);
  if (!needle || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent font-semibold text-fg">
        {text.slice(at, at + needle.length)}
      </mark>
      {text.slice(at + needle.length)}
    </>
  );
}

/**
 * While searching: messages that contain the words, newest first, then conversations whose
 * name matches. Choosing a message opens its conversation there.
 */
export function SearchResults({
  conversations,
  query,
  onOpenMatch,
  isLive,
  renderConversation,
}: SearchResultsProps) {
  const t = useTranslations('Messages.search');
  const td = useTranslations('Messages.days');
  const local = searchMessages(conversations, query);
  const remote = useMessageSearch(query, isLive);
  // Times read "4:33 PM", "Yesterday", "Fri" against when the search opened.
  const [now] = useState(Date.now);

  const matches = useMemo<Match[]>(() => {
    if (!isLive) {
      return local.messages.map(({ conversation, message, text }) => ({
        key: message.id,
        conversation,
        messageId: message.id,
        isMine: message.from === ME,
        text,
        time: formatClock(message.time),
      }));
    }
    const byId = new Map(conversations.map((conversation) => [conversation.id, conversation]));
    const words = { today: td('today'), yesterday: td('yesterday') };
    return remote.matches.flatMap(({ conversationId, message }) => {
      const conversation = byId.get(conversationId);
      // A conversation the list doesn't show (an account that's gone) can't be opened, and
      // messages from people you blocked stay out of search.
      if (!conversation || message.text === null || message.senderBlockedByYou) return [];
      const at = Date.parse(message.at);
      return [
        {
          key: message.id,
          conversation,
          messageId: message.id,
          isMine: message.fromMe,
          text: message.text,
          time: listTimeOf(at, now, words),
        },
      ];
    });
  }, [isLive, local.messages, remote.matches, conversations, td, now]);

  const isWaiting = isLive && remote.isSearching;
  const total = matches.length + local.conversations.length;

  return (
    <div className="flex animate-fade-in flex-col pb-2">
      <p role="status" className="sr-only">
        {isWaiting ? t('searching') : t('results', { count: total })}
      </p>
      <h2 className={cn(OVERLINE, 'px-4 pt-3 pb-1 text-fg-tertiary md:pt-1')}>
        {t('messages', { count: matches.length })}
      </h2>
      {isLive && remote.isTooShort ? (
        <p className="px-4 py-2 text-body-sm text-fg-secondary">{t('tooShort')}</p>
      ) : null}
      {isWaiting && matches.length === 0 ? <MatchesSkeleton label={t('searching')} /> : null}
      {isLive && remote.isError ? (
        <div className="flex flex-col items-start gap-2 px-4 py-2">
          <p role="alert" className="text-body-sm text-fg-secondary">
            {t('failed')}
          </p>
          <Button variant="secondary" size="sm" onClick={remote.retry}>
            {t('retry')}
          </Button>
        </div>
      ) : null}
      <ul className="flex flex-col">
        {matches.map((match) => (
          <li key={match.key} className="animate-fade-in">
            <MatchRow match={match} query={query} onOpen={() => onOpenMatch(match.messageId)} />
          </li>
        ))}
      </ul>
      {isLive && remote.hasMore ? (
        <div className="flex justify-center px-4 py-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={remote.loadMore}
            isLoading={remote.isLoadingMore}
            loadingLabel={t('loadingMore')}
          >
            {t('more')}
          </Button>
        </div>
      ) : null}
      {/* No conversation's name matches: no "Conversations · 0" heading over nothing. */}
      {local.conversations.length > 0 ? (
        <>
          <h2 className={cn(OVERLINE, 'animate-fade-in px-4 pt-3 pb-1 text-fg-tertiary')}>
            {t('conversations', { count: local.conversations.length })}
          </h2>
          <ul className="flex flex-col">
            {local.conversations.map((conversation) => (
              <li key={conversation.id}>{renderConversation(conversation)}</li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function MatchRow({ match, query, onOpen }: { match: Match; query: string; onOpen: () => void }) {
  const tl = useTranslations('Messages.list');
  const avatar = avatarOf(match.conversation);
  return (
    <PrefetchLink
      href={conversationHref(match.conversation.id)}
      onClick={onOpen}
      className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 ease-out outline-none hover:bg-subtle focus-visible:shadow-[inset_0_0_0_2px_var(--color-focus)]"
    >
      <PresenceAvatar
        initials={avatar.initials}
        tone={avatar.tone}
        photoUrl={avatar.photoUrl}
        size={36}
        presence={presenceOf(match.conversation)}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-body-md text-fg">
            {titleOf(match.conversation)}
          </span>
          <span className="shrink-0 text-caption text-fg-tertiary">{match.time}</span>
        </span>
        <span className="line-clamp-2 text-body-sm text-fg-secondary">
          {match.isMine ? tl('you', { text: '' }) : null}
          <Highlighted text={match.text} query={query} />
        </span>
      </span>
    </PrefetchLink>
  );
}

/** Searching: two rows shaped like matches. */
function MatchesSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col">
      {['w-[60%]', 'w-[44%]'].map((width) => (
        <div key={width} className="flex items-center gap-3 px-4 py-3">
          <Bone className="size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className={cn('h-3.5', width)} />
            <Bone className="h-3 w-[80%]" />
          </div>
        </div>
      ))}
    </div>
  );
}
