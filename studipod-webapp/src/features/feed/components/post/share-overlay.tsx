'use client';

import { Deferred } from '@/components/ui/deferred';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState, type FormEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { apiId } from '../../api/adapt';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { syncFeed } from '../../lib/feed-sync';
import type { FeedTarget } from '../../lib/feed-ui-store';
import { FEED_PEOPLE, findFeedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedPerson } from '../../lib/types';
import { useSafetyToasts } from '../safety/use-safety-toasts';
import { FeedAvatar } from '../feed-avatar';
import { closeOverlay, useOverlaySnapshot } from './overlay-return';
import { targetPersonId } from './post-lookup';
import { sendToChats, useShareChats, type ShareChat } from './share-recipients';

/** Your study groups in the sample (Messages has the same Final FRCA group). */
export const SHARE_GROUPS = [
  {
    id: 'group-final-frca-sep-2027',
    name: 'Final FRCA · Sep 2027',
    initials: 'FG',
    memberCount: 6,
  },
  { id: 'group-physics-evenings', name: 'Physics evenings', initials: 'PE', memberCount: 4 },
] as const;

/**
 * Partners you can send to: never someone you blocked, nor the person the post, reel or
 * profile belongs to (they already have it).
 */
export function sharePartners(
  target: FeedTarget,
  blocked: Readonly<Record<string, true>>,
): FeedPerson[] {
  const ownerId = targetPersonId(target, [], {});
  return FEED_PEOPLE.filter(
    (person) => person.relationship === 'partner' && !blocked[person.id] && person.id !== ownerId,
  );
}

const matches = (name: string, query: string) =>
  name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

/**
 * With the API, a post or reel shared (link copied, or sent) counts once more: the count goes
 * up at once and the server keeps it. Profiles have no count.
 */
export function countShare(target: FeedTarget): void {
  if (target.type !== 'post' && target.type !== 'reel') return;
  const id = target.id;
  syncFeed(async (api) => {
    const { shareCount } = await api.share(id);
    const cache = useFeedCache.getState();
    const post = cache.posts[id];
    const reel = cache.reels[id];
    cache.remember({
      ...(post ? { posts: [{ ...post, shareCount }] } : {}),
      ...(reel ? { reels: [{ ...reel, shareCount }] } : {}),
    });
  });
}

function RecipientRow({
  label,
  detail,
  avatar,
  isChecked,
  onToggle,
}: {
  label: string;
  detail: string;
  avatar: ReactNode;
  isChecked: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={isChecked}
        onClick={onToggle}
        className={cn(
          'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
          isChecked ? 'bg-subtle' : 'hover:bg-subtle',
        )}
      >
        {avatar}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body-md font-medium text-fg">{label}</span>
          <span className="truncate text-caption text-fg-secondary">{detail}</span>
        </span>
        <span
          aria-hidden
          className={cn(
            'grid size-[18px] shrink-0 place-items-center rounded-xs border transition-[background-color,border-color] duration-150 ease-out',
            isChecked
              ? 'border-transparent bg-action-primary text-on-brand'
              : 'border-line-strong bg-surface',
          )}
        >
          {isChecked ? <ShellIcon name="check" size={12} className="animate-pop" /> : null}
        </span>
      </button>
    </li>
  );
}

function GroupAvatar({ group }: { group: { initials: string } }) {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#2563eb] text-caption font-medium text-white"
    >
      {group.initials}
    </span>
  );
}

/** Your real chats, with the API. */
type LiveChats = {
  chats: readonly ShareChat[] | undefined;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  queryClient: QueryClient;
};

/** One row to tick: a partner or a study group (sample people, or a live chat). */
type Recipient = { id: string; label: string; detail: string; avatar: ReactNode };

const OVERLINE =
  'px-2 pt-2 pb-1 text-caption font-medium tracking-wide text-fg-secondary uppercase max-md:sr-only';

/** A recipient row is at least 56px; the list scrolls past six of them. */
const ROW_HEIGHT = 58;
const ROWS_IN_VIEW = 6;

/** About as tall as the rows will be, for the frame before they are drawn. */
function rowsHeight(count: number): number {
  return Math.min(count, ROWS_IN_VIEW) * ROW_HEIGHT;
}

function ShareForm({
  target,
  titleId,
  isFromViewer,
  live,
}: {
  target: FeedTarget;
  titleId: string;
  isFromViewer?: boolean;
  live?: LiveChats;
}) {
  const t = useTranslations('Feed.Share');
  const format = useFormatter();
  const toasts = useSafetyToasts();
  const [isSending, setIsSending] = useState(false);
  const searchId = useId();
  const messageId = useId();
  const blocked = useFeedStore((state) => state.blocked);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const profileName = target.type === 'profile' ? (findFeedPerson(target.id)?.name ?? '') : '';

  const ownerId = targetPersonId(target, [], {});
  const liveChats = (live?.chats ?? []).filter(
    (chat) => matches(chat.name, query) && (!ownerId || chat.personId !== apiId(ownerId)),
  );
  const partners: Recipient[] = live
    ? liveChats
        .filter((chat) => chat.kind === 'partner')
        .map((chat) => ({
          id: chat.id,
          label: chat.name,
          detail: chat.profession
            ? t('partnerWith', { profession: chat.profession })
            : t('partnerOnly'),
          avatar: <FeedAvatar person={chat} size={40} />,
        }))
    : sharePartners(target, blocked)
        .filter((person) => matches(person.name, query))
        .map((person) => ({
          id: person.id,
          label: person.name,
          detail: t('partnerDetail', { exam: person.exam }),
          avatar: <FeedAvatar person={person} size={40} />,
        }));
  const groups: Recipient[] = live
    ? liveChats
        .filter((chat) => chat.kind === 'group')
        .map((chat) => ({
          id: chat.id,
          label: chat.name,
          detail: t('groupDetail', { count: chat.memberCount }),
          avatar: <GroupAvatar group={chat} />,
        }))
    : SHARE_GROUPS.filter((group) => matches(group.name, query)).map((group) => ({
        id: group.id,
        label: group.name,
        detail: t('groupDetail', { count: group.memberCount }),
        avatar: <GroupAvatar group={group} />,
      }));
  const toggle = (id: string) =>
    setPicked((ids) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const isOwnProfile = target.type === 'profile' && target.id === ME_ID;
  const title =
    target.type === 'profile'
      ? isOwnProfile
        ? t('titleOwnProfile')
        : t('titleProfile', { name: profileName })
      : target.type === 'reel'
        ? t('titleReel')
        : isFromViewer
          ? t('titlePost')
          : t('titleSharePost');
  const body =
    target.type === 'profile'
      ? isOwnProfile
        ? t('bodyOwnProfile')
        : t('bodyProfile', { name: profileName })
      : target.type === 'reel'
        ? t('bodyReel')
        : t('bodyPost');

  const sendLive = async (chats: LiveChats) => {
    const chosen = (chats.chats ?? []).filter((chat) => picked.has(chat.id));
    setIsSending(true);
    const { sent, failed } = await sendToChats(target, chosen, message, chats.queryClient);
    setIsSending(false);
    if (sent.length > 0) {
      toasts.sent(
        target.type,
        sent.filter((chat) => chat.kind === 'partner').map((chat) => chat.name),
        sent.filter((chat) => chat.kind === 'group').map((chat) => chat.name),
      );
      countShare(target);
    }
    if (failed.length > 0) {
      notify.error({
        id: 'share-not-sent',
        title: t('notSentTitle'),
        description: t('notSent', { recipients: format.list(failed.map((chat) => chat.name)) }),
        dismissLabel: t('dismiss'),
      });
      // The ones that failed stay ticked so Send tries them again.
      setPicked(new Set(failed.map((chat) => chat.id)));
      return;
    }
    closeOverlay();
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (picked.size === 0 || isSending) return;
    if (live) {
      void sendLive(live);
      return;
    }
    const people = FEED_PEOPLE.filter((person) => picked.has(person.id)).map(
      (person) => person.name,
    );
    const groupNames = SHARE_GROUPS.filter((group) => picked.has(group.id)).map(
      (group) => group.name,
    );
    toasts.sent(target.type, people, groupNames);
    countShare(target);
    closeOverlay();
  };

  return (
    <form onSubmit={onSubmit} className="flex min-h-0 flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-h4 font-semibold text-fg md:text-h3">
            {title}
          </h2>
          {/* A shared profile keeps its line and message box on phones too (design). */}
          <p
            className={cn(
              'text-body-sm text-fg-secondary',
              target.type !== 'profile' && 'max-md:hidden',
            )}
          >
            {body}
          </p>
        </div>
        <button
          type="button"
          onClick={() => closeOverlay()}
          aria-label={t('close')}
          className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="x" size={20} />
        </button>
      </div>

      <label htmlFor={searchId} className="sr-only">
        {t('search')}
      </label>
      <div className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-line bg-surface px-3 transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-focus focus-within:shadow-focus">
        <ShellIcon name="search" size={16} className="shrink-0 text-fg-tertiary" />
        <input
          id={searchId}
          type="search"
          value={query}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('search')}
          className="h-full min-w-0 flex-1 bg-transparent text-body-sm text-fg outline-none placeholder:text-fg-tertiary"
        />
      </div>

      <div className="-mx-2 flex max-h-[min(320px,40dvh)] min-h-0 flex-col overflow-y-auto px-0">
        {live?.isLoading ? (
          <p role="status" className="px-2 py-6 text-center text-body-sm text-fg-secondary">
            {t('loadingChats')}
          </p>
        ) : live?.isError ? (
          <div className="flex flex-col items-center gap-2 px-2 py-6 text-center">
            <p className="text-body-sm text-fg-secondary">{t('chatsError')}</p>
            <Button variant="secondary" size="sm" onClick={live.retry}>
              {t('tryAgain')}
            </Button>
          </div>
        ) : partners.length + groups.length === 0 ? (
          <p className="px-2 py-6 text-center text-body-sm text-fg-secondary">
            {query.trim() ? t('noResults', { query: query.trim() }) : t('noPartners')}
          </p>
        ) : null}
        {/* A long list of chats follows a frame after the popup, so its motion starts at once. */}
        <Deferred
          fallback={
            <div
              aria-hidden
              className="shrink-0"
              style={{ height: rowsHeight(partners.length + groups.length) }}
            />
          }
        >
          {partners.length > 0 ? (
            <>
              <h3 className={OVERLINE}>{t('partners')}</h3>
              <ul className="flex flex-col gap-0.5">
                {partners.map((row) => (
                  <RecipientRow
                    key={row.id}
                    label={row.label}
                    detail={row.detail}
                    avatar={row.avatar}
                    isChecked={picked.has(row.id)}
                    onToggle={() => toggle(row.id)}
                  />
                ))}
              </ul>
            </>
          ) : null}
          {groups.length > 0 ? (
            <>
              <h3 className={OVERLINE}>{t('groups')}</h3>
              <ul className="flex flex-col gap-0.5">
                {groups.map((row) => (
                  <RecipientRow
                    key={row.id}
                    label={row.label}
                    detail={row.detail}
                    avatar={row.avatar}
                    isChecked={picked.has(row.id)}
                    onToggle={() => toggle(row.id)}
                  />
                ))}
              </ul>
            </>
          ) : null}
        </Deferred>
      </div>

      <label htmlFor={messageId} className="sr-only">
        {t('message')}
      </label>
      <input
        id={messageId}
        value={message}
        maxLength={500}
        autoComplete="off"
        onChange={(event) => setMessage(event.target.value)}
        placeholder={t('message')}
        className={cn(
          'h-10 shrink-0 rounded-lg border border-line bg-surface px-3 text-body-sm text-fg placeholder:text-fg-tertiary focus:border-focus focus:shadow-focus focus:outline-none',
          // Phones type at 16px so the page doesn't zoom.
          target.type === 'profile' ? 'max-md:text-body-lg' : 'max-md:hidden',
        )}
      />

      <div className="flex items-center gap-3 md:justify-between">
        <Button
          variant="secondary"
          size="md"
          className="h-12 flex-1 md:h-10 md:flex-none"
          onClick={() => {
            void toasts.copyLink(target);
            countShare(target);
            closeOverlay();
          }}
        >
          <ShellIcon name="link" size={16} />
          {t('copyLink')}
        </Button>
        <Button
          type="submit"
          size="md"
          disabled={picked.size === 0 || isSending}
          aria-busy={isSending}
          className="h-12 flex-1 md:h-10 md:flex-none"
        >
          <ShellIcon name="send" size={16} />
          {isSending ? t('sending') : t('send', { count: picked.size })}
        </Button>
      </div>
    </form>
  );
}

/** With the API: the form lists your real chats and sends the post to them. */
function LiveShareForm(props: { target: FeedTarget; titleId: string; isFromViewer?: boolean }) {
  const queryClient = useQueryClient();
  const chats = useShareChats(true);
  return (
    <ShareForm
      {...props}
      live={{
        chats: chats.data,
        isLoading: chats.isPending,
        isError: chats.isError,
        retry: () => void chats.refetch(),
        queryClient,
      }}
    />
  );
}

/**
 * Send (design "Share post", "Send post", "Send reel" and "Share profile"; a sheet on phones):
 * search, then your partners and study groups to tick, an optional message (not on phones), Copy link and
 * "Send to 2". Sending says who it went to in a toast.
 */
export function ShareOverlay() {
  const titleId = useId();
  const { overlay, shown } = useOverlaySnapshot('share');
  const key = shown ? `${shown.target.type}:${shown.target.id}` : 'none';
  return (
    <Dialog
      open={!!overlay}
      labelledBy={titleId}
      onDismiss={() => closeOverlay()}
      isSheetOnPhone
      className="md:max-h-[calc(100dvh-48px)] md:w-[520px]"
    >
      {shown ? (
        isFeedLive() ? (
          <LiveShareForm
            key={key}
            target={shown.target}
            titleId={titleId}
            isFromViewer={shown.isFromViewer}
          />
        ) : (
          <ShareForm
            key={key}
            target={shown.target}
            titleId={titleId}
            isFromViewer={shown.isFromViewer}
          />
        )
      ) : (
        <h2 id={titleId} className="sr-only" />
      )}
    </Dialog>
  );
}
