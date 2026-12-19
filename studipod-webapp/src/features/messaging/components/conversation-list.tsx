'use client';

import { usePartnersListPrefetch } from '@/features/matching/hooks/use-partners-prefetch';
import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type ReactNode } from 'react';

import { useMediaQuery } from '@/hooks/use-media-query';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useMinuteNow, usePresenceWords } from '@/lib/presence/use-presence';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard, keepFocus } from '@/lib/utilities/focus';
import { formatClock } from '@/lib/utilities/clock';

import {
  avatarOf,
  CONVERSATION_FILTERS,
  filterConversations,
  filterCounts,
  isReceivedRequest,
  isUnread,
  presenceOf,
  presenceTextOf,
  previewOf,
  titleOf,
  type Conversation,
  type ConversationFilter,
  type Preview,
} from '../lib/sample-messages';
import { useLongPress } from '../hooks/use-long-press';
import { ActionPopup } from './action-menu';
import { useConversationActions } from './conversation-actions';
import { ListEmpty, ListError, ListSkeleton, TabEmpty } from './messages-states';
import { PresenceAvatar } from './presence-avatar';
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
  // New message lists your partners: they start loading when its button is touched.
  const newMessageIntent = usePartnersListPrefetch();
  const isSearching = isReady && query.trim().length > 0;
  // Message requests open as their own list. Until you choose, it follows the open
  // conversation: a request opened from a link or a notification shows its list.
  const [requestsChoice, setIsRequestsOpen] = useState<boolean | null>(null);
  const isRequestsOpen =
    requestsChoice ??
    conversations.some((entry) => entry.id === selectedId && isReceivedRequest(entry));
  const requestsCount = conversations.filter(isReceivedRequest).length;
  // Once the last request is accepted or deleted, the list goes back to the conversations.
  if (requestsChoice === true && isReady && requestsCount === 0) setIsRequestsOpen(null);
  const showsRequests = isRequestsOpen && !isSearching;
  // The conversation held on a touch screen: its actions popup, then any popup they open.
  const [held, setHeld] = useState<{ id: string; isOpen: boolean } | null>(null);
  const heldConversation = held ? conversations.find((entry) => entry.id === held.id) : undefined;
  const hold = (id: string) => setHeld({ id, isOpen: true });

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
            {...newMessageIntent}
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
              onMouseDown={keepFocus}
              onClick={() => {
                onQueryChange('');
                focusWithoutKeyboard(searchRef.current);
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
                onHold={() => hold(conversation.id)}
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
            onHold={hold}
            onShowArchived={() => onFilterChange('archived')}
          />
        ) : null}
      </div>
      {held && heldConversation ? (
        <HeldConversationActions
          key={held.id}
          conversation={heldConversation}
          isLive={isLive}
          isOpen={held.isOpen}
          onOpenChange={(isOpen) => setHeld({ id: held.id, isOpen })}
        />
      ) : null}
    </section>
  );
}

type HeldActionsProps = {
  conversation: Conversation;
  isLive: boolean;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

/**
 * A held conversation's actions, the same as its ⋯ (View profile, Book a session, Mute, Mark
 * as unread, Archive, Block, Report; for groups Group info, Mute, Mark as unread, Archive
 * group) in the centred popup, with the popups they open. Stays mounted after the actions
 * popup closes so those popups can finish; closed without a choice, focus returns to the row.
 */
function HeldConversationActions({ conversation, isLive, isOpen, onOpenChange }: HeldActionsProps) {
  const actions = useConversationActions(conversation, isLive);
  return (
    <>
      <ActionPopup
        open={isOpen}
        onOpenChange={onOpenChange}
        title={titleOf(conversation)}
        items={actions.conversationMenu}
        onSelect={actions.onConversationAction}
        onReturnFocus={() =>
          document
            .querySelector<HTMLElement>(`[data-conversation-id="${CSS.escape(conversation.id)}"]`)
            ?.focus()
        }
      />
      {actions.dialogs}
    </>
  );
}

type FilterTabsProps = {
  conversations: readonly Conversation[];
  value: ConversationFilter;
  onChange: (filter: ConversationFilter) => void;
  isDisabled: boolean;
  filters: readonly ConversationFilter[];
};

/** Shown on a filter's badge: past 99 it stays "99+" so the tabs keep their width. */
const BADGE_MAX = 99;

/**
 * All · Unread · Groups · Archived: a compact segmented control (28px items, 36px on phones).
 * Each filter carries a small badge with its unread conversations (hidden at 0), on every
 * screen; the counts follow the list as messages arrive and are read.
 */
function FilterTabs({ conversations, value, onChange, isDisabled, filters }: FilterTabsProps) {
  const t = useTranslations('Messages.filters');
  const counts = filterCounts(conversations);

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
        const count = counts[filter];
        return (
          <button
            key={filter}
            type="button"
            role="radio"
            data-filter={filter}
            aria-checked={isChecked}
            aria-label={count > 0 ? t('withCount', { name: t(filter), count }) : undefined}
            tabIndex={isChecked ? 0 : -1}
            disabled={isDisabled}
            onClick={() => onChange(filter)}
            className={cn(
              'flex h-9 min-w-0 flex-auto cursor-pointer items-center justify-center gap-1 rounded-md px-1 text-caption font-medium md:h-7',
              'transition-[background-color,color,box-shadow] duration-200 ease-out',
              'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed',
              isChecked
                ? 'bg-surface text-fg shadow-elevation-xs'
                : 'text-fg-secondary hover:text-fg',
            )}
          >
            <span className="min-w-0 truncate">{t(filter)}</span>
            {count > 0 ? (
              <span
                key={count}
                aria-hidden
                data-filter-count={filter}
                className="grid h-4 min-w-4 shrink-0 animate-pop place-items-center rounded-full bg-action-primary px-1 text-[10px] leading-none font-semibold text-on-brand tabular-nums"
              >
                {count > BADGE_MAX ? `${BADGE_MAX}+` : count}
              </span>
            ) : null}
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
  /** Touch screens: a press and hold on a row opens its actions. */
  onHold: (conversationId: string) => void;
  /** Above the rows: the way into Message requests. */
  header?: ReactNode;
  /** All, when every chat is archived: switches to Archived. */
  onShowArchived: () => void;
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
        <TabEmpty kind="requests" />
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

function ConversationRows({
  conversations,
  filter,
  selectedId,
  onOpen,
  onHold,
  header,
  onShowArchived,
}: RowsProps) {
  const t = useTranslations('Messages.list');
  const shown = filterConversations(conversations, filter);
  const hasArchived = conversations.some((conversation) => conversation.isArchived);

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
        filter === 'all' ? (
          // Only message requests, or every chat archived.
          hasArchived ? (
            <TabEmpty kind="allArchived" onShowArchived={onShowArchived} />
          ) : (
            <ListEmpty />
          )
        ) : (
          <TabEmpty kind={filter} />
        )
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
                onHold={() => onHold(conversation.id)}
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
      case 'sharedPost':
      case 'sharedProfile': {
        const words = t(preview.kind);
        if (preview.by === 'member') {
          return t('member', { firstName: preview.firstName ?? '', text: words });
        }
        return preview.by === 'me' ? t('you', { text: words }) : words;
      }
      case 'storyReply':
        return preview.byMe ? t('storyReplyMine') : t('storyReply', { text: preview.text });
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

type RowProps = {
  conversation: Conversation;
  isSelected: boolean;
  onOpen: () => void;
  /** Touch screens: a press and hold opens the conversation's actions instead of the chat. */
  onHold?: () => void;
};

function ConversationRow({ conversation, isSelected, onOpen, onHold }: RowProps) {
  const t = useTranslations('Messages.list');
  const previewText = usePreviewText();
  const avatar = avatarOf(conversation);
  const title = titleOf(conversation);
  const isNewPartner = conversation.isNewPartner && !conversation.hasOpened;
  const hasUnread = isUnread(conversation);
  const count = conversation.unread;
  const preview = previewText(previewOf(conversation));
  const presence = presenceOf(conversation);
  // "Online", "Last seen 12 min ago" or "Offline", refreshed every minute; nothing when
  // hidden (by either of you), blocked, or a group.
  const status = presenceTextOf(conversation, usePresenceWords(), useMinuteNow());
  const extras = [
    status,
    count > 0 ? t('unread', { count }) : conversation.isMarkedUnread ? t('markedUnread') : null,
    conversation.isMuted ? t('muted') : null,
  ].filter(Boolean);
  const hold = useLongPress(onHold);

  return (
    <PrefetchLink
      // The open chat's row closes it again (tablet and desktop, where the list stays in view).
      href={isSelected ? SHELL_ROUTES.messages : conversationHref(conversation.id)}
      onClick={onOpen}
      {...hold.handlers}
      data-conversation-id={conversation.id}
      aria-current={isSelected ? 'page' : undefined}
      aria-label={[
        title,
        preview,
        formatClock(conversation.timeLabel),
        ...extras,
        ...(isSelected ? [t('closeChat')] : []),
      ].join(', ')}
      className={cn(
        'flex items-center gap-3 px-4 py-3 outline-none',
        // A held row shows its actions: no text selection or the browser's link menu.
        hold.isEnabled && 'select-none [-webkit-touch-callout:none]',
        'transition-colors duration-150 ease-out focus-visible:shadow-[inset_0_0_0_2px_var(--color-focus)]',
        isSelected ? 'bg-brand-soft' : 'hover:bg-subtle active:bg-subtle',
      )}
    >
      <PresenceAvatar
        initials={avatar.initials}
        tone={avatar.tone}
        photoUrl={avatar.photoUrl}
        size={44}
        presence={presence}
      />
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
            {formatClock(conversation.timeLabel)}
          </span>
        </span>
        {status ? (
          // Tablet and desktop: the status under the name. Phones keep rows compact: the
          // avatar's dot shows it and the row's label says it.
          <span
            aria-hidden
            data-presence-text={presence}
            className={cn(
              'hidden animate-fade-in truncate text-caption md:block',
              presence === 'online' ? 'text-success-fg' : 'text-fg-tertiary',
            )}
          >
            {status}
          </span>
        ) : null}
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
    </PrefetchLink>
  );
}
