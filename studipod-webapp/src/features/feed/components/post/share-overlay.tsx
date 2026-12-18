'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import type { FeedTarget } from '../../lib/feed-ui-store';
import { FEED_PEOPLE, findFeedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedPerson } from '../../lib/types';
import { useSafetyToasts } from '../safety/use-safety-toasts';
import { FeedAvatar } from '../feed-avatar';
import { closeOverlay, useOverlaySnapshot } from './overlay-return';
import { targetPersonId } from './post-lookup';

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

type ShareGroup = (typeof SHARE_GROUPS)[number];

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

function GroupAvatar({ group }: { group: ShareGroup }) {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#2563eb] text-caption font-medium text-white"
    >
      {group.initials}
    </span>
  );
}

const OVERLINE =
  'px-2 pt-2 pb-1 text-caption font-medium tracking-wide text-fg-secondary uppercase max-md:sr-only';

function ShareForm({
  target,
  titleId,
  isFromViewer,
}: {
  target: FeedTarget;
  titleId: string;
  isFromViewer?: boolean;
}) {
  const t = useTranslations('Feed.Share');
  const toasts = useSafetyToasts();
  const searchId = useId();
  const messageId = useId();
  const blocked = useFeedStore((state) => state.blocked);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const profileName = target.type === 'profile' ? (findFeedPerson(target.id)?.name ?? '') : '';

  const partners = sharePartners(target, blocked).filter((person) => matches(person.name, query));
  const groups = SHARE_GROUPS.filter((group) => matches(group.name, query));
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

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (picked.size === 0) return;
    const people = FEED_PEOPLE.filter((person) => picked.has(person.id)).map(
      (person) => person.name,
    );
    const groupNames = SHARE_GROUPS.filter((group) => picked.has(group.id)).map(
      (group) => group.name,
    );
    toasts.sent(target.type, people, groupNames);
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
        {partners.length + groups.length === 0 ? (
          <p className="px-2 py-6 text-center text-body-sm text-fg-secondary">
            {query.trim() ? t('noResults', { query: query.trim() }) : t('noPartners')}
          </p>
        ) : null}
        {partners.length > 0 ? (
          <>
            <h3 className={OVERLINE}>{t('partners')}</h3>
            <ul className="flex flex-col gap-0.5">
              {partners.map((person) => (
                <RecipientRow
                  key={person.id}
                  label={person.name}
                  detail={t('partnerDetail', { exam: person.exam })}
                  avatar={<FeedAvatar person={person} size={40} />}
                  isChecked={picked.has(person.id)}
                  onToggle={() => toggle(person.id)}
                />
              ))}
            </ul>
          </>
        ) : null}
        {groups.length > 0 ? (
          <>
            <h3 className={OVERLINE}>{t('groups')}</h3>
            <ul className="flex flex-col gap-0.5">
              {groups.map((group) => (
                <RecipientRow
                  key={group.id}
                  label={group.name}
                  detail={t('groupDetail', { count: group.memberCount })}
                  avatar={<GroupAvatar group={group} />}
                  isChecked={picked.has(group.id)}
                  onToggle={() => toggle(group.id)}
                />
              ))}
            </ul>
          </>
        ) : null}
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
            closeOverlay();
          }}
        >
          <ShellIcon name="link" size={16} />
          {t('copyLink')}
        </Button>
        <Button
          type="submit"
          size="md"
          disabled={picked.size === 0}
          className="h-12 flex-1 md:h-10 md:flex-none"
        >
          <ShellIcon name="send" size={16} />
          {t('send', { count: picked.size })}
        </Button>
      </div>
    </form>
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
        <ShareForm
          key={key}
          target={shown.target}
          titleId={titleId}
          isFromViewer={shown.isFromViewer}
        />
      ) : (
        <h2 id={titleId} className="sr-only" />
      )}
    </Dialog>
  );
}
