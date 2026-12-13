'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type ReactNode } from 'react';

import { useMediaQuery } from '@/hooks/use-media-query';

import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import {
  avatarOf,
  CONVERSATION_FILTERS,
  filterConversations,
  isReceivedRequest,
  isUnread,
  previewOf,
  titleOf,
  type Conversation,
  type ConversationFilter,
  type Preview,
} from '../lib/sample-messages';
import { ListEmpty, ListError, ListSkeleton } from './messages-states';
import { SearchResults } from './search-results';

export type ListState = 'ready' | 'loading' | 'error' | 'empty';

type ConversationListProps = {
  state: ListState;
  conversations: readonly Conversation[];
  selectedId: string | null;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
  query: string;
  onQueryChange: (query: string) => void;
  /** A search result was chosen: its message is highlighted in the thread. */
  onOpenMatch: (messageId: string | null) => void;
  onNewMessage: () => void;
  onRetry: () => void;
  /** With the API there are no group chats yet: the Groups filter is hidden. */
  isLive?: boolean;
};

export const conversationHref = (id: string) => `${SHELL_ROUTES.messages}/${id}` as Route;

/**
 * The conversation list (design "Messages / list", 360px on desktop, 300px on tablets, the
 * whole screen on phones): title and New message, search, the All / Unread / Groups /
 * Archived filter, then the conversations, newest first. While searching, matching
 * messages and conversations show instead.
 */
export function ConversationList({
  state,
  conversations,
  selectedId,
  filter,
  onFilterChange,
  query,
  onQueryChange,
  onOpenMatch,
  onNewMessage,
  onRetry,
  isLive = false,
}: ConversationListProps) {
  const t = useTranslations('Messages');
  const titleId = useId();
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  // Tablets' 300px list takes the short placeholder too.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isReady = state === 'ready';
  const isSearching = isReady && query.trim().length > 0;
  // Message requests open as their own list. Until you choose, it follows the open
  // conversation: a request opened from a link or a notification shows its list.
  const [requestsChoice, setIsRequestsOpen] = useState<boolean | null>(null);
  const isRequestsOpen =
    requestsChoice ??
    conversations.some((entry) => entry.id === selectedId && isReceivedRequest(entry));
  const requestsCount = conversations.filter(isReceivedRequest).length;
  const showsRequests = isRequestsOpen && !isSearching;

  return (
    <section aria-labelledby={titleId} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 p-4 max-md:px-0 max-md:pt-0">
        {/* Phones: the top bar names the page, so the heading is for screen readers only. */}
        <div className="flex items-center justify-between gap-3 max-md:contents">
          <h1
            id={titleId}
            className="text-[20px] leading-7 font-semibold tracking-[-0.1px] text-fg max-md:sr-only"
          >
            {t('title')}
          </h1>
          <button
            type="button"
            onClick={onNewMessage}
            aria-label={t('newMessage')}
            disabled={!isReady}
            className={cn(
              'grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg bg-action-primary text-on-brand shadow-elevation-sm max-md:hidden',
              'hover:bg-action-primary-hover transition-[background-color,transform,opacity] duration-150 ease-out active:scale-95',
              'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            <ShellIcon name="plus" size={18} />
          </button>
        </div>

        <div
          className={cn(
            'flex h-11 items-center gap-2 rounded-lg border border-transparent bg-subtle px-3 md:h-9',
            'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
            'focus-within:border-focus focus-within:bg-surface focus-within:shadow-focus max-md:border-line max-md:bg-surface',
          )}
        >
          <ShellIcon name="search" size={16} className="shrink-0 text-fg-tertiary" />
          <label htmlFor={searchId} className="sr-only">
            {t('search.label')}
          </label>
          <input
            ref={searchRef}
            id={searchId}
            type="search"
            value={query}
            disabled={!isReady}
            autoComplete="off"
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.preventDefault();
                onQueryChange('');
              }
            }}
            placeholder={isDesktop ? t('search.placeholder') : t('search.placeholderShort')}
            className="h-full min-w-0 flex-1 bg-transparent text-body-sm text-fg outline-none placeholder:text-fg-tertiary disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                searchRef.current?.focus();
              }}
              aria-label={t('search.clear')}
              className="-mr-1 grid size-7 shrink-0 animate-pop cursor-pointer place-items-center rounded-full text-fg-tertiary hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
            >
              <ShellIcon name="x" size={14} />
            </button>
          ) : null}
        </div>

        {isSearching || showsRequests ? null : (
          <FilterTabs
            conversations={conversations}
            value={filter}
            onChange={onFilterChange}
            isDisabled={!isReady}
            filters={CONVERSATION_FILTERS}
          />
        )}
      </div>

      <div
        className={cn(
          'scrollbar-none flex min-h-0 flex-1 flex-col md:overflow-y-auto',
          'max-md:flex-none max-md:overflow-hidden max-md:rounded-2xl max-md:border max-md:border-line max-md:bg-surface',
        )}
      >
        {state === 'loading' ? <ListSkeleton /> : null}
        {state === 'error' ? <ListError onRetry={onRetry} /> : null}
        {state === 'empty' ? <ListEmpty /> : null}
        {isReady && isSearching ? (
          <SearchResults
            conversations={conversations}
            query={query}
            onOpenMatch={onOpenMatch}
            isLive={isLive}
            renderConversation={(conversation) => (
              <ConversationRow
                conversation={conversation}
                isSelected={false}
                onOpen={() => onOpenMatch(null)}
              />
            )}
          />
        ) : null}
        {isReady && showsRequests ? (
          <RequestRows
            conversations={conversations}
            selectedId={selectedId}
            onBack={() => setIsRequestsOpen(false)}
            onOpen={() => onOpenMatch(null)}
          />
        ) : null}
        {isReady && !isSearching && !showsRequests ? (
          <ConversationRows
            header={
              filter === 'all' && requestsCount > 0 ? (
                <RequestsEntry count={requestsCount} onOpen={() => setIsRequestsOpen(true)} />
              ) : null
            }
            conversations={conversations}
            filter={filter}
            selectedId={selectedId}
            onOpen={() => onOpenMatch(null)}
          />
        ) : null}
      </div>
    </section>
  );
}

type FilterTabsProps = {
  conversations: readonly Conversation[];
  value: ConversationFilter;
  onChange: (filter: ConversationFilter) => void;
  isDisabled: boolean;
  filters: readonly ConversationFilter[];
};

/** All · Unread · Groups · Archived: a compact segmented control (28px items). */
function FilterTabs({ conversations, value, onChange, isDisabled, filters }: FilterTabsProps) {
  const t = useTranslations('Messages.filters');
  const unread = filterConversations(conversations, 'unread').length;
  const archived = filterConversations(conversations, 'archived').length;
  const labelFor = (filter: ConversationFilter) => {
    if (filter === 'unread' && unread > 0) return t('unreadCount', { count: unread });
    if (filter === 'archived' && archived > 0 && value === 'archived') {
      return t('archivedCount', { count: archived });
    }
    return t(filter);
  };

  return (
    <div
      role="radiogroup"
      aria-label={t('label')}
      onKeyDown={(event) => {
        const index = filters.indexOf(value);
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        const next = filters.at((index + step) % filters.length);
        if (!next) return;
        onChange(next);
        event.currentTarget.querySelector<HTMLElement>(`[data-filter="${next}"]`)?.focus();
      }}
      className="flex gap-0.5 rounded-lg bg-subtle p-0.5 max-md:bg-line/60"
    >
      {filters.map((filter) => {
        const isChecked = value === filter;
        return (
          <button
            key={filter}
            type="button"
            role="radio"
            data-filter={filter}
            aria-checked={isChecked}
            tabIndex={isChecked ? 0 : -1}
            disabled={isDisabled}
            onClick={() => onChange(filter)}
            className={cn(
              'h-9 min-w-0 flex-auto cursor-pointer truncate rounded-md px-1 text-caption font-medium md:h-7',
              'transition-[background-color,color,box-shadow] duration-200 ease-out',
              'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed',
              isChecked
                ? 'bg-surface text-fg shadow-elevation-xs'
                : 'text-fg-secondary hover:text-fg',
            )}
          >
            {labelFor(filter)}
          </button>
        );
      })}
    </div>
  );
}

type RowsProps = {
  conversations: readonly Conversation[];
  filter: ConversationFilter;
  selectedId: string | null;
  onOpen: () => void;
  /** Above the rows: the way into Message requests. */
  header?: ReactNode;
};

/** "Message requests · 2 people want to message you", at the top of All. */
function RequestsEntry({ count, onOpen }: { count: number; onOpen: () => void }) {
  const t = useTranslations('Messages.list');
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex w-full animate-fade-in cursor-pointer items-center gap-3 px-4 py-3 text-left',
        'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none',
        'max-md:border-b max-md:border-line',
      )}
    >
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-icon-brand md:size-10"
      >
        <ShellIcon name="mail" size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body-md font-semibold text-fg">{t('requestsRow')}</span>
        <span className="truncate text-body-sm text-fg-secondary">
          {t('requestsRowHint', { count })}
        </span>
      </span>
      <span className="grid h-5 min-w-5 shrink-0 animate-pop place-items-center rounded-full bg-action-primary px-1.5 text-caption font-semibold text-on-brand">
        {count}
      </span>
      <ShellIcon name="chev-right" size={16} className="shrink-0 text-fg-tertiary" />
    </button>
  );
}

type RequestRowsProps = {
  conversations: readonly Conversation[];
  selectedId: string | null;
  onBack: () => void;
  onOpen: () => void;
};

/** Message requests: Back, what a request is, then each one, newest first. */
function RequestRows({ conversations, selectedId, onBack, onOpen }: RequestRowsProps) {
  const t = useTranslations('Messages.list');
  const shown = filterConversations(conversations, 'requests');
  return (
    <div className="flex animate-enter flex-col">
      <div className="flex items-center gap-2 px-2 pt-2 md:pt-0">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('requestsBack')}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:size-8 md:rounded-lg"
        >
          <ShellIcon name="chev-left" size={18} />
        </button>
        <h2 className="text-body-md font-semibold text-fg">{t('requestsTitle')}</h2>
      </div>
      <p className="mx-4 mt-2 mb-1 flex gap-2 rounded-lg bg-subtle px-3 py-2 text-caption text-fg-secondary">
        <ShellIcon name="info" size={14} className="mt-px shrink-0 text-fg-tertiary" />
        {t('requestsNote')}
      </p>
      {shown.length === 0 ? (
        <p role="status" className="px-4 py-10 text-center text-body-sm text-fg-secondary">
          {t('requestsEmpty')}
        </p>
      ) : (
        <ul
          aria-label={t('requestsTitle')}
          className="flex enter-stagger flex-col max-md:divide-y max-md:divide-line"
        >
          {shown.map((conversation) => (
            <li key={conversation.id}>
              <ConversationRow
                conversation={conversation}
                isSelected={conversation.id === selectedId}
                onOpen={onOpen}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ConversationRows({ conversations, filter, selectedId, onOpen, header }: RowsProps) {
  const t = useTranslations('Messages.list');
  const shown = filterConversations(conversations, filter);
  const emptyKey =
    filter === 'archived' ? 'archivedEmpty' : filter === 'groups' ? 'groupsEmpty' : 'unreadEmpty';

  return (
    <>
      {header}
      {filter === 'archived' ? (
        <p className="mx-4 mt-3 mb-1 flex animate-fade-in gap-2 rounded-lg bg-subtle px-3 py-2 text-caption text-fg-secondary md:mt-0">
          <ShellIcon name="info" size={14} className="mt-px shrink-0 text-fg-tertiary" />
          {t('archivedNote')}
        </p>
      ) : null}
      {shown.length === 0 ? (
        <p
          role="status"
          className="animate-fade-in px-4 py-10 text-center text-body-sm text-fg-secondary"
        >
          {t(emptyKey)}
        </p>
      ) : (
        <ul
          key={filter}
          aria-label={t('label')}
          className="flex enter-stagger flex-col max-md:divide-y max-md:divide-line"
        >
          {shown.map((conversation) => (
            <li key={conversation.id}>
              <ConversationRow
                conversation={conversation}
                isSelected={conversation.id === selectedId}
                onOpen={onOpen}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function usePreviewText() {
  const t = useTranslations('Messages.list');
  return (preview: Preview): string => {
    switch (preview.kind) {
      case 'new':
        return t('newPartner');
      case 'text':
        if (preview.by === 'me') return t('you', { text: preview.text });
        if (preview.by === 'member') {
          return t('member', { firstName: preview.firstName ?? '', text: preview.text });
        }
        return preview.text;
      case 'invite':
        return preview.byMe
          ? t('inviteMine', { short: preview.short })
          : t('invite', { short: preview.short });
      case 'accepted':
        return t('accepted', { short: preview.short });
      case 'declined':
        return t('declined', { short: preview.short });
      case 'blocked':
        return t('blocked', { name: preview.name });
      case 'file': {
        const words =
          preview.file.kind === 'image' ? t('photo') : t('pdf', { name: preview.file.name });
        if (preview.by === 'member') {
          return t('member', { firstName: preview.firstName ?? '', text: words });
        }
        return preview.by === 'me' ? t('you', { text: words }) : words;
      }
      case 'requestDraft':
        return t('requestDraft');
      case 'removed':
        return t('removed');
      case 'fromBlocked':
        return t('blockedSender');
      case 'deleted':
        return preview.byMe ? t('deletedMine') : t('deleted');
      default:
        return '';
    }
  };
}

type RowProps = { conversation: Conversation; isSelected: boolean; onOpen: () => void };

function ConversationRow({ conversation, isSelected, onOpen }: RowProps) {
  const t = useTranslations('Messages.list');
  const previewText = usePreviewText();
  const avatar = avatarOf(conversation);
  const title = titleOf(conversation);
  const isNewPartner = conversation.isNewPartner && !conversation.hasOpened;
  const hasUnread = isUnread(conversation);
  const count = conversation.unread;
  const preview = previewText(previewOf(conversation));
  const extras = [
    avatar.isOnline && conversation.kind === 'direct' ? t('online') : null,
    count > 0 ? t('unread', { count }) : conversation.isMarkedUnread ? t('markedUnread') : null,
    conversation.isMuted ? t('muted') : null,
  ].filter(Boolean);

  return (
    <Link
      href={conversationHref(conversation.id)}
      onClick={onOpen}
      aria-current={isSelected ? 'page' : undefined}
      aria-label={[title, preview, conversation.timeLabel, ...extras].join(', ')}
      className={cn(
        'flex items-center gap-3 px-4 py-3 outline-none',
        'transition-colors duration-150 ease-out focus-visible:shadow-[inset_0_0_0_2px_var(--color-focus)]',
        isSelected ? 'bg-brand-soft' : 'hover:bg-subtle active:bg-subtle',
      )}
    >
      <span className="relative shrink-0">
        <Avatar initials={avatar.initials} tone={avatar.tone} size={44} />
        {conversation.kind === 'direct' && avatar.hasPresence ? (
          <span
            aria-hidden
            className={cn(
              'absolute top-8 left-8 size-3 rounded-full border-2 border-surface',
              avatar.isOnline ? 'bg-success-fg' : 'bg-line-strong',
            )}
          />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-body-md text-fg',
              hasUnread && 'font-medium',
            )}
          >
            {title}
          </span>
          {conversation.isMuted ? (
            <ShellIcon name="bell" size={12} className="shrink-0 text-fg-tertiary" />
          ) : null}
          <span
            className={cn(
              'shrink-0 text-caption',
              hasUnread ? 'font-medium text-link' : 'text-fg-tertiary',
            )}
          >
            {conversation.timeLabel}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-body-sm',
              hasUnread ? 'text-fg' : 'text-fg-secondary',
            )}
          >
            {preview}
          </span>
          {isNewPartner ? (
            <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-info-fg">
              {t('newBadge')}
            </span>
          ) : count > 0 || conversation.isMarkedUnread ? (
            <span
              key={count}
              className="grid h-5 min-w-5 shrink-0 animate-pop place-items-center rounded-full bg-action-primary px-1.5 text-caption font-medium text-on-brand"
            >
              {count > 0 ? count : ''}
            </span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}
