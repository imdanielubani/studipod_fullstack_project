'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import type { MessageMention } from '../api';
import { useLongPress } from '../hooks/use-long-press';
import { mentionParts } from '../lib/mentions';
import { messageParts } from '../lib/message-links';
import {
  ME,
  personOf,
  type MessageItem,
  type PersonId,
  type QuotedItem,
  type Reaction,
  type ThreadItem,
} from '../lib/sample-messages';
import { formatDatesInText } from '@/lib/utilities/date-text';

export const OVERLINE = 'text-[11px] leading-4 font-semibold tracking-[0.88px] uppercase';

/** People are shown by their full name everywhere, in groups too. */
export function nameOf(id: PersonId): string {
  return personOf(id).name;
}

/**
 * Date between days, a line either side (design "Divider / date"), in the date format chosen
 * in Settings ("Wednesday 25 Nov" or "25/11"; Today and Yesterday stay words).
 */
export function DateDivider({ label: worded }: { label: string }) {
  const label = formatDatesInText(worded);
  return (
    <div role="separator" aria-label={label} className="flex items-center gap-3 py-2">
      <span aria-hidden className="h-px flex-1 bg-line" />
      <span aria-hidden className="text-caption font-medium text-fg-tertiary">
        {label}
      </span>
      <span aria-hidden className="h-px flex-1 bg-line" />
    </div>
  );
}

/** "2 NEW MESSAGES": where the unread part of a thread starts. */
export function NewMessagesDivider({ count }: { count: number }) {
  const t = useTranslations('Messages.thread');
  const label = t('newMessages', { count });
  return (
    <div
      role="separator"
      aria-label={label}
      className="flex animate-fade-in items-center gap-3 py-1"
    >
      <span aria-hidden className="h-px flex-1 bg-danger-fg/40" />
      <span aria-hidden className={cn(OVERLINE, 'text-danger-fg')}>
        {label}
      </span>
      <span aria-hidden className="h-px flex-1 bg-danger-fg/40" />
    </div>
  );
}

/** A note from StudiPod in the thread ("You accepted this session · Wed 20:25"). */
export function SystemNote({ item }: { item: Extract<ThreadItem, { kind: 'system' }> }) {
  return (
    <p className="mx-auto flex w-fit max-w-full animate-pop items-center gap-1.5 rounded-full bg-subtle px-3 py-1 text-center text-caption text-fg-secondary">
      <ShellIcon
        name={item.tone === 'success' ? 'check-circle' : 'info'}
        size={14}
        className={cn('shrink-0', item.tone === 'success' ? 'text-success-fg' : 'text-fg-tertiary')}
      />
      {item.text}
    </p>
  );
}

/** "Sarah is typing…": three dots that rise in turn (still under reduced motion). */
export function TypingIndicator({ personId }: { personId: PersonId }) {
  const t = useTranslations('Messages.thread');
  const person = personOf(personId);
  return (
    <div className="flex animate-fade-in items-end gap-2" role="status">
      <Avatar initials={person.initials} tone={person.tone} photoUrl={person.photoUrl} size={28} />
      <span className="flex h-6 w-[52px] items-center justify-center gap-1 rounded-full border border-line bg-surface">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            aria-hidden
            style={{ animationDelay: `${dot * 160}ms` }}
            className="size-1.5 rounded-full bg-fg-tertiary motion-safe:animate-[typing-dot_1.2s_ease-in-out_infinite]"
          />
        ))}
      </span>
      <span className="text-caption text-fg-tertiary">
        {t('typing', { firstName: person.firstName })}
      </span>
    </div>
  );
}

/**
 * A group message from someone you blocked, collapsed to one line: who sent it and Show
 * message. No menu, reactions or reply while it is collapsed.
 */
export function BlockedMessageRow({
  item,
  isNew,
  onShow,
}: {
  item: MessageItem;
  isNew: boolean;
  onShow: () => void;
}) {
  const t = useTranslations('Messages.thread');
  const name = nameOf(item.from);
  return (
    <div
      data-message-id={item.id}
      data-blocked-message
      // In line with the bubbles, past the 28px avatar and its gap, on every screen.
      className={cn('flex min-w-0 pl-9', isNew ? 'animate-enter' : 'animate-fade-in')}
    >
      <p className="flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-2xl border border-dashed border-line bg-subtle px-3 py-1.5 text-caption text-fg-secondary">
        <ShellIcon name="user" size={14} className="shrink-0 text-fg-tertiary" />
        <span className="min-w-0 break-words">{t('blockedSender', { name })}</span>
        <button
          type="button"
          onClick={onShow}
          aria-label={t('showBlockedLabel', { name })}
          className="-my-1 min-h-8 cursor-pointer rounded-sm px-0.5 font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none max-md:min-h-11"
        >
          {t('showBlocked')}
        </button>
      </p>
    </div>
  );
}

type BubbleRowProps = {
  item: MessageItem;
  isGroup: boolean;
  /** Same sender as the message before: no repeated name. */
  isContinued: boolean;
  isHighlighted: boolean;
  /** A reply's quote was chosen: ringed like a search match, without its label. */
  isFocused?: boolean;
  isNew: boolean;
  /** The ⋯ for this message (Copy, Report, Delete); tablet and desktop show it on hover. */
  actions?: ReactNode;
  /** Reactions under the bubble. */
  reactions?: ReactNode;
  /** Phones: a press and hold opens the actions. */
  onLongPress?: () => void;
  onRetry?: () => void;
  children: ReactNode;
};

/**
 * One message in the thread: theirs on the left with a 28px avatar, the candidate's on the
 * right, the time (and for the candidate's own, Delivered or Seen) underneath.
 */
export function BubbleRow({
  item,
  isGroup,
  isContinued,
  isHighlighted,
  isFocused = false,
  isNew,
  actions,
  reactions,
  onLongPress,
  onRetry,
  children,
}: BubbleRowProps) {
  const t = useTranslations('Messages.thread');
  const isMine = item.from === ME;
  const sender = item.from === ME ? null : personOf(item.from);
  const status = item.kind === 'text' ? item.status : undefined;
  const isFailed = status === 'failed';
  const isEdited = item.kind === 'text' && item.isEdited === true && item.isDeleted !== true;
  const tr = useTranslations('Groups.roles');
  const itemRole = item.kind === 'invite' ? undefined : item.role;
  // Owners and moderators are named after the sender; plain members aren't.
  const role = itemRole && itemRole !== 'member' ? tr(itemRole) : undefined;

  // Phones: a right click opens the actions too (there is no ⋯ to hover).
  const press = useLongPress(onLongPress, { contextMenu: 'open' });

  const senderLabel = sender
    ? role
      ? t('senderRole', { name: nameOf(sender.id), role })
      : nameOf(sender.id)
    : null;

  return (
    <div
      data-message-id={item.id}
      className={cn(
        'group/message flex items-end gap-2',
        isMine ? 'flex-row-reverse' : 'flex-row',
        isNew && (isMine ? 'origin-bottom-right animate-pop' : 'animate-enter'),
      )}
    >
      {sender ? (
        <Avatar
          initials={sender.initials}
          tone={sender.tone}
          photoUrl={sender.photoUrl}
          size={28}
          className={cn('mb-5', isGroup && isContinued && 'invisible')}
        />
      ) : null}
      <div
        className={cn(
          'flex max-w-[min(460px,82%)] min-w-0 flex-col gap-1',
          isMine ? 'items-end' : 'items-start',
        )}
      >
        {isGroup && senderLabel && !isContinued ? (
          <span className="px-1 text-caption font-medium text-fg-secondary">{senderLabel}</span>
        ) : null}
        {isHighlighted ? (
          <span className={cn(OVERLINE, 'px-1 text-link')}>{t('searchMatch')}</span>
        ) : null}
        {/* Never wider than the column, so wide cards (invitations, files) shrink to fit. */}
        <div
          className={cn(
            'flex max-w-full items-center gap-1',
            isMine ? 'flex-row-reverse' : 'flex-row',
          )}
        >
          <div
            {...press.handlers}
            className={cn(
              'min-w-0 rounded-2xl transition-shadow duration-200 ease-out',
              (isHighlighted || isFocused) && 'shadow-focus',
              onLongPress && 'select-none [-webkit-touch-callout:none]',
            )}
          >
            {children}
          </div>
          {actions ? (
            // Phones keep the wrapper (it holds the long-press popup) and hide only the ⋯.
            <div className="opacity-0 transition-opacity duration-150 ease-out group-focus-within/message:opacity-100 group-hover/message:opacity-100 has-[[aria-expanded=true]]:opacity-100">
              {actions}
            </div>
          ) : null}
        </div>
        {reactions}
        <p
          className={cn(
            'flex items-center gap-1 px-1 text-caption',
            isFailed ? 'text-danger-fg' : 'text-fg-tertiary',
          )}
        >
          {isFailed ? (
            <>
              <ShellIcon name="info" size={14} />
              <span>{t('notSent', { time: formatClock(item.time) })}</span>
              <span aria-hidden>·</span>
              <button
                type="button"
                onClick={onRetry}
                className="cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t('retry')}
              </button>
            </>
          ) : (
            <>
              <span>{formatClock(item.time)}</span>
              {isEdited ? (
                <>
                  <span aria-hidden>·</span>
                  <span>{t('edited')}</span>
                </>
              ) : null}
              {isMine && status ? <DeliveryMark status={status} /> : null}
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function DeliveryMark({ status }: { status: 'sent' | 'delivered' | 'seen' }) {
  const t = useTranslations('Messages.thread');
  if (status === 'seen') {
    return (
      <span className="flex animate-fade-in items-center gap-0.5 text-link">
        <span aria-hidden>·</span>
        <ShellIcon name="check" size={14} />
        {t('seen')}
      </span>
    );
  }
  return (
    <span className="flex animate-fade-in items-center gap-0.5">
      {status === 'delivered' ? <ShellIcon name="check" size={14} /> : <span aria-hidden>·</span>}
      {t(status)}
    </span>
  );
}

/** The words of a text message (and its file), in a bubble that points to whoever wrote it. */
export function TextBubble({
  text,
  isMine,
  isFailed,
  isRemoved = false,
  quote,
  file,
  isPhoto = false,
  mentions,
}: {
  text: string;
  isMine: boolean;
  isFailed: boolean;
  /** Group chats: people it names; their "@Full Name" stands out (yours most). */
  mentions?: readonly MessageMention[] | undefined;
  /** Removed by StudiPod or deleted for everyone: a muted note in place of the text. */
  isRemoved?: boolean;
  /** The message it replies to, above the text. */
  quote?: ReactNode;
  /** Its photo or PDF, above the caption. */
  file?: ReactNode;
  /** The file is a photo: it fills the bubble with a thin edge. */
  isPhoto?: boolean;
}) {
  const fillsBubble = Boolean(file) && isPhoto && !isRemoved;
  return (
    <div
      className={cn(
        'flex flex-col gap-1.5 text-body-md',
        fillsBubble ? 'p-1' : 'px-4 py-2',
        isRemoved
          ? 'rounded-2xl border border-dashed border-line bg-subtle text-fg-tertiary italic'
          : isMine
            ? isFailed
              ? 'rounded-2xl rounded-br-sm border border-danger-fg/40 bg-danger-bg text-fg'
              : 'rounded-2xl rounded-br-sm bg-action-primary text-on-brand'
            : 'rounded-2xl rounded-bl-sm border border-line bg-surface text-fg',
        quote && !fillsBubble ? 'pt-2.5' : null,
      )}
    >
      {quote ? <div className={cn(fillsBubble && 'px-1.5 pt-1')}>{quote}</div> : null}
      {isRemoved ? null : file}
      {text ? (
        <p className={cn('break-words whitespace-pre-wrap', fillsBubble && 'px-2.5 pb-1')}>
          {isRemoved ? (
            text
          ) : (
            <LinkedText text={text} isMine={isMine && !isFailed} mentions={mentions} />
          )}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A message's words with its web addresses as links (http and https only; a bare `www.`
 * opens over https). They open in a new tab and never tell the site where they came from.
 * Group chats' "@Full Name" mentions stand out (in bold; yours on a tint). React escapes the
 * words; nothing is set as HTML, and screen readers read it as written.
 */
export function LinkedText({
  text,
  isMine,
  mentions,
}: {
  text: string;
  isMine: boolean;
  mentions?: readonly MessageMention[] | undefined;
}) {
  return messageParts(text).map((part, index) =>
    part.kind === 'link' ? (
      <a
        // The parts never move, so their place is a stable key.
        key={`link-${index}`}
        href={part.href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          'rounded-sm [overflow-wrap:anywhere] underline decoration-1 underline-offset-2',
          'transition-[color,text-decoration-color] duration-150 ease-out',
          'focus-visible:shadow-focus focus-visible:outline-none',
          isMine
            ? 'text-on-brand decoration-on-brand/60 hover:decoration-on-brand'
            : 'text-link decoration-link/40 hover:decoration-link',
        )}
      >
        {part.text}
      </a>
    ) : (
      <Fragment key={`text-${index}`}>
        {mentions && mentions.length > 0 ? (
          <MentionedText text={part.text} mentions={mentions} isMine={isMine} />
        ) : (
          part.text
        )}
      </Fragment>
    ),
  );
}

/** Plain words with each "@Full Name" it mentions in a styled span. */
function MentionedText({
  text,
  mentions,
  isMine,
}: {
  text: string;
  mentions: readonly MessageMention[];
  isMine: boolean;
}) {
  return mentionParts(text, mentions).map((part, index) =>
    part.kind === 'mention' ? (
      <span
        // The parts never move, so their place is a stable key.
        key={`mention-${index}`}
        data-mention={part.isMe ? 'me' : 'other'}
        className={cn(
          'font-semibold',
          isMine
            ? 'text-on-brand'
            : part.isMe
              ? 'rounded-sm bg-brand-soft px-0.5 text-link'
              : 'text-link',
        )}
      >
        {part.text}
      </span>
    ) : (
      <Fragment key={`plain-${index}`}>{part.text}</Fragment>
    ),
  );
}

/** "Photo" or "PDF: notes.pdf" for a quoted file without a caption. */
function fileWords(
  quote: QuotedItem,
  t: ReturnType<typeof useTranslations<'Messages.reply'>>,
): string {
  if (!quote.attachment) return '';
  return quote.attachment.kind === 'image' ? t('photo') : t('pdf', { name: quote.attachment.name });
}

/**
 * The message a reply quotes, inside its bubble: who wrote it and its first lines. Choosing
 * it scrolls to that message (loading older ones if needed).
 */
export function ReplyQuote({
  quote,
  isOnBrand,
  onOpen,
}: {
  quote: QuotedItem;
  /** Inside your own blue bubble. */
  isOnBrand: boolean;
  onOpen?: () => void;
}) {
  const t = useTranslations('Messages.reply');
  const author = quote.from === ME ? t('you') : nameOf(quote.from);
  const words = quote.isRemoved
    ? t('removed')
    : quote.isDeleted
      ? t('deleted')
      : quote.text || fileWords(quote, t);
  const isGone = quote.isRemoved === true || quote.isDeleted === true;
  const content = (
    <>
      <span className="block truncate text-caption font-semibold">{author}</span>
      <span className={cn('line-clamp-2 text-body-sm', isGone && 'italic')}>{words}</span>
    </>
  );
  const className = cn(
    'block w-full min-w-0 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left not-italic',
    isOnBrand
      ? 'border-on-brand/70 bg-on-brand/15 text-on-brand'
      : 'border-action-primary bg-subtle text-fg-secondary',
  );
  if (!onOpen || isGone) return <span className={className}>{content}</span>;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('open', { name: author })}
      className={cn(
        className,
        'cursor-pointer transition-[background-color,transform] duration-150 ease-out active:scale-[0.98]',
        'focus-visible:shadow-focus focus-visible:outline-none motion-reduce:active:scale-100',
        isOnBrand ? 'hover:bg-on-brand/25' : 'hover:bg-line',
      )}
    >
      {content}
    </button>
  );
}

/**
 * Reactions under a bubble: each emoji with how many chose it. Choosing one sets it as yours
 * (or takes yours away); without `onToggle` they only show.
 */
export function ReactionChips({
  reactions,
  isMine,
  onToggle,
}: {
  reactions: readonly Reaction[];
  isMine: boolean;
  onToggle?: (emoji: string) => void;
}) {
  const t = useTranslations('Messages.reactions');
  if (reactions.length === 0) return null;
  return (
    <ul
      aria-label={t('label')}
      className={cn('-mt-2.5 flex flex-wrap gap-1 px-2', isMine ? 'justify-end' : 'justify-start')}
    >
      {reactions.map((reaction) => {
        const label = reaction.isMine
          ? t('mine', { emoji: reaction.emoji, count: reaction.count })
          : t('theirs', { emoji: reaction.emoji, count: reaction.count });
        const chip = (
          <>
            <span aria-hidden className="text-[14px] leading-none">
              {reaction.emoji}
            </span>
            {reaction.count > 1 ? (
              <span aria-hidden className="text-caption font-medium">
                {reaction.count}
              </span>
            ) : null}
          </>
        );
        const className = cn(
          'flex h-6 min-w-6 animate-pop items-center justify-center gap-1 rounded-full border px-1.5 shadow-elevation-sm',
          reaction.isMine
            ? 'border-action-primary/40 bg-brand-soft text-link'
            : 'border-line bg-surface text-fg-secondary',
        );
        return (
          <li key={reaction.emoji}>
            {onToggle ? (
              <button
                type="button"
                aria-pressed={reaction.isMine}
                aria-label={label}
                onClick={() => onToggle(reaction.emoji)}
                className={cn(
                  className,
                  'cursor-pointer transition-transform duration-150 ease-out active:scale-90 motion-reduce:active:scale-100',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                )}
              >
                {chip}
              </button>
            ) : (
              <span role="img" aria-label={label} className={className}>
                {chip}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type ResourceCardProps = {
  title: string;
  detail: string;
};

/** A file shared to the group's Resources ("Shared revision notes"). */
export function ResourceCard({ title, detail }: ResourceCardProps) {
  const t = useTranslations('Messages.resource');
  return (
    <div className="flex w-[340px] max-w-full items-center gap-3 rounded-2xl rounded-bl-sm border border-line bg-surface p-3">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="folder" size={20} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-body-md font-medium text-fg">{title}</p>
        <p className="text-caption text-fg-tertiary">{detail}</p>
      </div>
      <Link
        href={SHELL_ROUTES.resources}
        aria-label={t('openLabel', { title })}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'shrink-0')}
      >
        {t('open')}
      </Link>
    </div>
  );
}
