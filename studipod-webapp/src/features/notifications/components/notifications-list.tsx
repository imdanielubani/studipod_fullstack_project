'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { NotificationView } from '../api';
import { notificationRowSelector, useDeleteNotification } from '../hooks/use-delete-notifications';
import { useMarkRead, useNotificationsFeed, useUnreadCount } from '../hooks/use-notifications';
import { feedItems } from '../lib/feed';
import {
  matchesFilter,
  PAGE_FILTERS,
  PANEL_FILTERS,
  type NotificationFilter,
} from '../lib/notification-kinds';
import { groupByDay } from '../lib/notification-time';
import { isPendingDelete, usePendingDeletes } from '../lib/pending-deletes';
import type { NotificationsPreview } from '../lib/preview';
import { NotificationRow } from './notification-row';

type NotificationsListProps = {
  /** The bell dropdown (three tabs) or the Notifications page (all filters, by day). */
  variant: 'panel' | 'page';
  preview?: NotificationsPreview;
  /** Called after a row is opened (the panel closes). */
  onOpened?: () => void;
  className?: string;
};

/**
 * Notifications from the API, newest first: filters over the rows, then "Show older
 * notifications" for the next 20. Opening one marks it read and follows its link; deleting
 * one folds it away with an Undo toast, and focus moves to the row after it. Loading, empty
 * and couldn't load states fill the list's place.
 */
export function NotificationsList({
  variant,
  preview = 'default',
  onOpened,
  className,
}: NotificationsListProps) {
  const t = useTranslations('Notifications');
  const feed = useNotificationsFeed({ enabled: preview === 'default' });
  const markRead = useMarkRead();
  const deleteNotification = useDeleteNotification();
  const pending = usePendingDeletes((state) => state.pending);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  // On the Feed, an empty list speaks about feed activity (design 20B, Notifications).
  const isOnFeed = /^\/(feed|people)(\/|$)/.test(usePathname() ?? '');
  const unread = useUnreadCount();
  const rootRef = useRef<HTMLDivElement>(null);
  // Times are counted from when the list last loaded, so they don't change under the pointer.
  const now = feed.dataUpdatedAt;

  const items = preview === 'empty' ? [] : feedItems(feed.data);
  const isRemoved = (item: NotificationView) => isPendingDelete(pending, item.id);
  const kept = items.filter((item) => !isRemoved(item));
  // Deleted rows waiting for Undo no longer count as unread (as on the bell).
  const keptUnread = kept.filter((item) => item.isUnread).length;
  const unreadCount = preview === 'default' ? (unread ?? keptUnread) : keptUnread;
  // Deleted rows stay in place (folded) so Undo can unfold them where they were.
  const shown = items.filter((item) => matchesFilter(item, filter));
  const visible = shown.filter((item) => !isRemoved(item));

  const open = (item: NotificationView) => {
    if (item.isUnread) markRead.mutate([item.id]);
    onOpened?.();
  };

  const remove = (item: NotificationView) => {
    const index = visible.findIndex((entry) => entry.id === item.id);
    const neighbour = visible[index + 1] ?? visible[index - 1];
    deleteNotification(item);
    // The row folds away: focus moves to the next one, or to the filters when none is left.
    requestAnimationFrame(() => {
      const root = rootRef.current;
      const target = neighbour
        ? root?.querySelector<HTMLElement>(notificationRowSelector(neighbour.id))
        : root?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      target?.focus();
    });
  };

  const isLoading = preview === 'loading' || (preview === 'default' && feed.isPending);
  const isError = preview === 'error' || (preview === 'default' && feed.isError && !feed.data);

  const body = (() => {
    if (isError)
      return <ListError onRetry={() => void feed.refetch()} isRetrying={feed.isFetching} />;
    if (isLoading) return <ListSkeleton rows={variant === 'panel' ? 4 : 6} />;
    if (kept.length === 0) {
      return isOnFeed ? <FeedActivityEmpty /> : <ListEmpty variant={variant} />;
    }
    if (visible.length === 0) {
      if (filter === 'feed') return <FeedActivityEmpty />;
      return (
        <p className="animate-fade-in px-5 py-10 text-center text-body-sm text-fg-tertiary">
          {t(`empty.${filter}`)}
        </p>
      );
    }
    const rows = (list: NotificationView[]) =>
      list.map((item) => (
        <NotificationRow
          key={item.id}
          item={item}
          now={now}
          onOpen={open}
          density={variant}
          onDelete={preview === 'default' ? remove : undefined}
          isRemoved={isRemoved(item)}
        />
      ));
    return (
      <div className="animate-fade-in">
        {variant === 'page' ? (
          groupByDay(shown, now)
            // A day whose every row is deleted loses its heading too.
            .filter(({ items: groupItems }) => groupItems.some((item) => !isRemoved(item)))
            .map(({ group, items: groupItems }) => (
              <section key={group} aria-label={t(`days.${group}`)}>
                <h3 className="border-b border-line bg-canvas px-5 py-2 text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
                  {t(`days.${group}`)}
                </h3>
                <ul>{rows(groupItems)}</ul>
              </section>
            ))
        ) : (
          <ul>{rows(shown)}</ul>
        )}
        {feed.hasNextPage ? (
          <LoadMore
            onLoad={() => void feed.fetchNextPage()}
            isLoading={feed.isFetchingNextPage}
            hasFailed={feed.isFetchNextPageError}
          />
        ) : null}
      </div>
    );
  })();

  return (
    <div ref={rootRef} className={cn('flex min-h-0 flex-col', className)}>
      <FilterTabs
        filters={variant === 'panel' ? PANEL_FILTERS : PAGE_FILTERS}
        value={filter}
        onChange={setFilter}
        unreadCount={unreadCount}
        variant={variant}
        panel={(panelId, labelledBy) => (
          <div
            role="tabpanel"
            id={panelId}
            aria-labelledby={labelledBy}
            aria-busy={isLoading}
            className="min-h-0 flex-auto overflow-y-auto overscroll-contain"
          >
            {body}
          </div>
        )}
      />
    </div>
  );
}

type FilterTabsProps = {
  filters: readonly NotificationFilter[];
  value: NotificationFilter;
  onChange: (filter: NotificationFilter) => void;
  unreadCount: number;
  variant: 'panel' | 'page';
  panel: (panelId: string, labelledBy: string) => ReactNode;
};

/**
 * Panel: underlined tabs (All, Unread · 3, Requests). Page: pills that scroll sideways on
 * phones. Arrow keys move between them. Motion: the underline grows and the pills recolour
 * over 150 to 200ms.
 */
function FilterTabs({ filters, value, onChange, unreadCount, variant, panel }: FilterTabsProps) {
  const t = useTranslations('Notifications');
  const tabsId = useId();

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = filters.indexOf(value);
    const next = filters[(index + step + filters.length) % filters.length] ?? 'all';
    onChange(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-filter="${next}"]`)?.focus();
  };

  const label = (filter: NotificationFilter) => (
    <>
      {t(`filters.${filter}`)}
      {filter === 'unread' && unreadCount > 0 ? (
        variant === 'panel' ? (
          ` · ${unreadCount}`
        ) : (
          <span className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-action-primary px-1.5 text-caption font-semibold text-on-brand">
            {unreadCount}
          </span>
        )
      ) : null}
    </>
  );

  return (
    <>
      <div
        role="tablist"
        aria-label={t('filtersLabel')}
        onKeyDown={onKeyDown}
        className={cn(
          'flex shrink-0',
          variant === 'panel'
            ? 'gap-5 border-b border-line px-5'
            : 'scrollbar-none gap-2 overflow-x-auto border-b border-line px-4 py-3 md:px-5',
        )}
      >
        {filters.map((filter) => {
          const isSelected = filter === value;
          return (
            <button
              key={filter}
              type="button"
              role="tab"
              id={`${tabsId}-${filter}`}
              data-filter={filter}
              aria-selected={isSelected}
              aria-controls={`${tabsId}-panel`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(filter)}
              className={cn(
                'cursor-pointer focus-visible:shadow-focus focus-visible:outline-none',
                variant === 'panel'
                  ? 'group/tab flex flex-col items-center gap-2 rounded-sm'
                  : cn(
                      'inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-body-sm font-medium whitespace-nowrap transition-colors duration-150 ease-out',
                      isSelected
                        ? 'border-action-primary bg-action-primary text-on-brand'
                        : 'border-line bg-surface text-fg hover:bg-subtle',
                    ),
              )}
            >
              {variant === 'panel' ? (
                <>
                  <span
                    className={cn(
                      'text-body-md font-medium transition-colors duration-150 ease-out',
                      isSelected ? 'text-link' : 'text-fg-secondary group-hover/tab:text-fg',
                    )}
                  >
                    {label(filter)}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      'h-0.5 w-full origin-center bg-action-primary transition-transform duration-200 ease-out',
                      isSelected ? 'scale-x-100' : 'scale-x-0',
                    )}
                  />
                </>
              ) : (
                label(filter)
              )}
            </button>
          );
        })}
      </div>
      {panel(`${tabsId}-panel`, `${tabsId}-${value}`)}
    </>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  const t = useTranslations('Notifications');
  return (
    <div role="status" className="flex animate-fade-in flex-col">
      <span className="sr-only">{t('loading')}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-start gap-3 border-b border-line px-5 py-3">
          <Bone className="size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2 pt-0.5">
            <Bone className="h-3.5 w-3/5" />
            <Bone className="h-3 w-4/5" />
            <Bone className="h-2.5 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ListEmpty({ variant }: { variant: 'panel' | 'page' }) {
  const t = useTranslations('Notifications');
  return (
    <div
      className={cn(
        'flex animate-enter flex-col items-center gap-3 px-6 text-center',
        variant === 'page' ? 'py-16 md:py-20' : 'py-10',
      )}
    >
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-brand-soft">
        <ShellIcon name="bell" size={22} className="text-icon-brand" />
      </span>
      <p className="text-body-md font-semibold text-fg">{t('emptyTitle')}</p>
      <p className="max-w-[320px] text-body-sm text-fg-secondary">{t('emptyBody')}</p>
    </div>
  );
}

/**
 * The Feed filter with nothing in it (design 20B · Feed, "Notifications (no feed activity
 * yet)"): an outlined bell and what will show here.
 */
function FeedActivityEmpty() {
  const t = useTranslations('Notifications');
  return (
    <div className="flex animate-enter flex-col items-center gap-3 px-6 py-10 text-center md:py-14">
      <span
        aria-hidden
        className="grid size-16 place-items-center rounded-full border-2 border-fg bg-surface"
      >
        <ShellIcon name="bell" size={24} className="text-fg" />
      </span>
      <p className="text-body-md font-semibold text-fg md:text-h4">{t('feedEmptyTitle')}</p>
      <p className="max-w-[320px] text-body-sm text-fg-secondary">{t('feedEmptyBody')}</p>
    </div>
  );
}

function ListError({ onRetry, isRetrying }: { onRetry: () => void; isRetrying: boolean }) {
  const t = useTranslations('Notifications');
  return (
    <div
      role="alert"
      className="flex animate-enter flex-col items-center gap-3 px-6 py-10 text-center"
    >
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-danger-bg">
        <ShellIcon name="alert" size={22} className="text-icon-danger" />
      </span>
      <p className="text-body-md font-semibold text-fg">{t('errorTitle')}</p>
      <p className="max-w-[320px] text-body-sm text-fg-secondary">{t('errorBody')}</p>
      <Button variant="secondary" size="md" onClick={onRetry} isLoading={isRetrying}>
        {isRetrying ? null : <ShellIcon name="refresh" size={16} />}
        {t('retry')}
      </Button>
    </div>
  );
}

function LoadMore({
  onLoad,
  isLoading,
  hasFailed,
}: {
  onLoad: () => void;
  isLoading: boolean;
  hasFailed: boolean;
}) {
  const t = useTranslations('Notifications');
  return (
    <div className="flex flex-col items-center gap-1 border-t border-line px-5 py-3">
      {hasFailed && !isLoading ? (
        <p role="alert" className="animate-fade-in text-caption text-danger-fg">
          {t('loadMoreFailed')}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onLoad}
        disabled={isLoading}
        aria-busy={isLoading}
        className="cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-progress disabled:text-fg-tertiary disabled:no-underline"
      >
        {isLoading ? t('loadingMore') : t('loadMore')}
      </button>
    </div>
  );
}
