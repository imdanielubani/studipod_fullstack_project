'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import type { IntentHandlers } from '@/features/app-shell/hooks/use-prefetch-on-intent';
import { newSessionHref, SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { ACCOUNT_STANDING_HREF } from '@/features/moderation/lib/standing-routes';
import { useMinuteNow } from '@/lib/presence/use-presence';
import { cn } from '@/lib/utilities/cn';

import {
  lastSeenWordsOf,
  memberCountOf,
  personOf,
  presenceOf,
  titleOf,
  type Conversation,
} from '../lib/sample-messages';
import { nameOf } from './thread-items';
import { localDayParts, numericDay } from '@/lib/utilities/date-preferences';
import { formatDatesInText } from '@/lib/utilities/date-text';

/**
 * "Online · Medical doctor · Manchester", "Last seen 12 min ago · …", "Offline · …" (shared but
 * never seen), "6 members · Chidi Okafor, Sarah Kelly, Rahul Patel and 3 more". The last seen
 * time refreshes every minute.
 */
export function useConversationStatus(conversation: Conversation) {
  const t = useTranslations('Messages.thread');
  const now = useMinuteNow();
  if (conversation.group) {
    const members = conversation.group.memberIds;
    const count = memberCountOf(conversation.group);
    // Live group chats know how many are in them; their names are on the group's page.
    if (members.length === 0) {
      const phoneLine = t('membersPhone', { count });
      return { isOnline: false, line: phoneLine, phoneLine };
    }
    return {
      isOnline: false,
      line: t('members', {
        count,
        names: members.slice(0, 3).map(nameOf).join(', '),
        more: count - 3,
      }),
      phoneLine: t('membersPhone', { count }),
    };
  }
  const person = conversation.personId ? personOf(conversation.personId) : null;
  if (!person) return { isOnline: false, line: '', phoneLine: '' };
  const about = [person.profession, person.city].filter(Boolean).join(' · ');
  // Hidden by either of you, unknown, or one of you blocked the other.
  if (presenceOf(conversation) === null) {
    // Online status hidden (by either of you) or unknown: what they do and where.
    return {
      isOnline: false,
      line: about,
      phoneLine: conversation.statusNote ? formatDatesInText(conversation.statusNote) : about,
    };
  }
  const when = person.isOnline ? null : lastSeenWordsOf(person, now);
  let short = t('offlineShort');
  if (person.isOnline) short = t('onlineShort');
  else if (when) short = t('lastSeenShort', { when });
  let line = [short, about].filter(Boolean).join(' · ');
  if (person.profession && person.city) {
    const where = { profession: person.profession, city: person.city };
    if (person.isOnline) line = t('online', where);
    else line = when ? t('lastSeen', { when, ...where }) : t('offline', where);
  }
  return {
    isOnline: person.isOnline,
    line,
    phoneLine: conversation.statusNote
      ? t('statusWithNote', { status: short, note: formatDatesInText(conversation.statusNote) })
      : short,
  };
}

type ThreadHeaderProps = {
  conversation: Conversation;
  leading: ReactNode;
  menu: ReactNode;
  /** A group chat's name opens Group info. */
  onOpenGroupInfo: () => void;
  /** Starts loading the group when its name is touched, hovered or focused. */
  groupInfoIntent?: IntentHandlers;
};

/**
 * Who the conversation is with. Tablet and desktop: avatar, name, status line, ⋯ and a close
 * button back to the list; a group's name opens Group info, as its ⋯ does. Phones: the top bar has the name (a group's opens Group
 * info) and ⋯, so a status strip sits under it.
 */
export function ThreadHeader({
  conversation,
  leading,
  menu,
  onOpenGroupInfo,
  groupInfoIntent,
}: ThreadHeaderProps) {
  const t = useTranslations('Messages.thread');
  const status = useConversationStatus(conversation);
  const isGroup = conversation.kind === 'group';
  const statusTone = status.isOnline ? 'text-success-fg' : 'text-fg-tertiary';
  const presence = presenceOf(conversation);

  return (
    <>
      <header className="hidden shrink-0 items-center gap-3 border-b border-line bg-surface px-5 py-3 md:flex">
        {leading}
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-body-md font-medium text-fg">
            {isGroup ? (
              <button
                type="button"
                {...groupInfoIntent}
                onClick={onOpenGroupInfo}
                aria-haspopup="dialog"
                className="max-w-full cursor-pointer truncate rounded-sm text-left underline-offset-2 transition-colors duration-150 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none motion-reduce:transition-none"
              >
                {titleOf(conversation)}
              </button>
            ) : (
              titleOf(conversation)
            )}
          </h2>
          <p className={cn('truncate text-caption', statusTone)}>{status.line}</p>
        </div>
        {menu}
        <Link
          href={SHELL_ROUTES.messages}
          aria-label={t('close')}
          title={t('close')}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none motion-reduce:transition-none"
        >
          <ShellIcon name="x" size={18} />
        </Link>
      </header>

      {isGroup ? (
        <p className="sticky top-14 z-10 flex min-h-10 items-center justify-center gap-2 border-b border-line bg-surface px-4 text-caption text-fg-tertiary md:hidden">
          <ShellIcon name="groups" size={14} className="shrink-0" />
          <span className="truncate">{status.phoneLine}</span>
        </p>
      ) : (
        <p
          className={cn(
            'sticky top-14 z-10 flex min-h-10 items-center justify-center gap-2 border-b border-line bg-surface px-4 text-caption md:hidden',
            statusTone,
          )}
        >
          {presence ? (
            <span
              aria-hidden
              data-presence={presence}
              className={cn(
                'size-2.5 shrink-0 animate-fade-in rounded-full transition-colors duration-300 ease-out motion-reduce:transition-none',
                presence === 'online'
                  ? 'bg-success-fg'
                  : 'border-[1.5px] border-line-strong bg-surface',
              )}
            />
          ) : null}
          <span className="truncate">{status.phoneLine}</span>
        </p>
      )}
    </>
  );
}

type ThreadBannerProps = {
  text: string;
  /** Leave out for a note with nothing to do (a partner you can't message). */
  action?: string;
  onAction?: () => void;
  /** Blocked: nothing can be sent, so the banner sits where the composer was. */
  isFinal?: boolean;
};

/** "This conversation is archived…" / "You blocked Sarah Kelly…" with Unarchive or Unblock. */
export function ThreadBanner({ text, action, onAction, isFinal = false }: ThreadBannerProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex animate-fade-in items-center gap-2 border-t border-line bg-subtle px-4 py-2.5 text-body-sm text-fg-secondary md:px-5',
        isFinal &&
          'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:pb-[calc(10px+env(safe-area-inset-bottom))]',
        !isFinal &&
          'max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(61px+env(safe-area-inset-bottom))] max-md:z-20',
      )}
    >
      <ShellIcon name="info" size={16} className="shrink-0 text-fg-tertiary" />
      <p className="min-w-0 flex-1">{text}</p>
      {action && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}

type NewPartnerIntroProps = {
  conversation: Conversation;
  onStarter: (text: string) => void;
};

/** A new partner with no messages yet: who they are, two ways to start, and an invitation. */
export function NewPartnerIntro({ conversation, onStarter }: NewPartnerIntroProps) {
  const t = useTranslations('Messages.newPartner');
  const person = conversation.personId ? personOf(conversation.personId) : null;
  if (!person) return null;
  return (
    <div className="m-auto flex max-w-[420px] animate-pop flex-col items-center gap-3 py-8 text-center">
      <span
        aria-hidden
        className="grid size-[52px] place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="message" size={22} />
      </span>
      <h2 className="text-h4 font-semibold text-fg">{t('title', { name: nameOf(person.id) })}</h2>
      <p className="text-body-sm text-fg-secondary">
        {conversation.starterNote ?? t('starterNote')}
      </p>
      <ul className="flex enter-stagger flex-wrap justify-center gap-2 pt-1">
        {(
          conversation.starters ?? [
            t('starterOne', { firstName: person.firstName }),
            t('starterTwo', { firstName: person.firstName }),
          ]
        ).map((starter) => (
          <li key={starter}>
            <button
              type="button"
              onClick={() => onStarter(starter)}
              className={cn(
                'cursor-pointer rounded-full border border-line bg-surface px-3 py-1.5 text-body-sm text-fg',
                'transition-[border-color,background-color,transform] duration-150 ease-out hover:border-line-strong hover:bg-subtle active:scale-[0.98]',
                'focus-visible:shadow-focus focus-visible:outline-none',
              )}
            >
              {starter}
            </button>
          </li>
        ))}
      </ul>
      <Link
        href={newSessionHref(conversation.personId)}
        className={cn(buttonVariants({ size: 'md' }), 'mt-2')}
      >
        <ShellIcon name="calendar" size={18} />
        {t('invite', { firstName: person.firstName })}
      </Link>
    </div>
  );
}

/** "Friday 19 December" (or "19/12"): restriction ends. */
export function longDate(iso: string): string {
  const numeric = numericDay(localDayParts(new Date(iso)), { withYear: false });
  if (numeric) return numeric;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(iso));
}

/** Where the composer was: sending is paused by a moderation decision until a date. */
export function RestrictionNote({ until }: { until: string | null }) {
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
