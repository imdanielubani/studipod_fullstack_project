'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard, keepFocus, TOUCH_SCREEN_QUERY } from '@/lib/utilities/focus';

import type { MessageMention } from '../api';
import { useMentionPicker } from '../hooks/use-mention-picker';
import type { MentionCandidate } from '../lib/mentions';
import { MESSAGE_MAX } from '../lib/sample-messages';
import {
  ATTACHMENT_ACCEPT,
  ComposerFile,
  fileProblemOf,
  pickFile,
  type FileProblem,
  type PickedFile,
} from './composer-file';
import { MentionSuggestions } from './mention-suggestions';

/** What the composer is doing besides writing a new message. */
export type ComposerContext = {
  kind: 'reply' | 'edit';
  /** "Replying to Sarah Kelly", "Editing message". */
  title: string;
  /** The quoted words. */
  text: string;
  onCancel: () => void;
};

type ComposerProps = {
  /** Who the message goes to ("Message to Sarah Kelly"). */
  recipient: string;
  value: string;
  onChange: (value: string) => void;
  /** `mentions`: group chats, the members it names as "@Full Name" (empty otherwise). */
  onSend: (text: string, mentions: readonly MessageMention[]) => void;
  /** "Invite to a session": a new session with this person invited; null hides it. */
  inviteHref: Route | null;
  /** The message box, so the thread can put the cursor back after sending. */
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** Replying to or editing a message: a bar above the box with Cancel. */
  context?: ComposerContext | null;
  /** A photo or PDF to send with the message (its caption); null when none. */
  file?: PickedFile | null;
  onFileChange?: (file: PickedFile | null) => void;
  /** Files can be sent (not in a message request's one message). */
  canAttach?: boolean;
  /** Its height whenever it changes (phones pin it over the thread, which keeps room for it). */
  onHeightChange?: (height: number) => void;
  /** Group chats: members to suggest after "@" (never you). Empty or absent: no mentions. */
  mentionCandidates?: readonly MentionCandidate[];
};

const NO_CANDIDATES: readonly MentionCandidate[] = [];

/** Tallest the message box grows before it scrolls (five lines). */
const MAX_HEIGHT = 120;

/**
 * Writing a message (design "Composer"). Tablet and desktop: Invite to a session, the message
 * box, Send and the keyboard hint. Phones: pinned to the bottom of the screen with a rounded
 * box and a round Send. Enter sends, Shift + Enter starts a new line (the hint saying so is
 * hidden on touch screens, which have no such keys); the box grows with
 * what's written up to five lines. The paperclip adds one photo or PDF (up to 50 MB); what's
 * written becomes its caption. In group chats, "@" and a name suggests the group's members;
 * picking one writes "@Full Name" and the message names them.
 */
export function Composer({
  recipient,
  value,
  onChange,
  onSend,
  inviteHref,
  inputRef,
  context = null,
  file = null,
  onFileChange,
  canAttach = false,
  onHeightChange,
  mentionCandidates = NO_CANDIDATES,
}: ComposerProps) {
  const t = useTranslations('Messages.composer');
  const hintId = useId();
  const isWide = useMediaQuery(TABLET_UP);
  // Touch screens have no Enter or Esc to press, so the keyboard hint isn't shown there.
  const isTouch = useMediaQuery(TOUCH_SCREEN_QUERY, false);
  const errorId = useId();
  const pickerRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [fileProblem, setFileProblem] = useState<FileProblem | null>(null);
  const isTooLong = value.length > MESSAGE_MAX;
  const isEditing = context?.kind === 'edit';
  const hasFile = file !== null && !isEditing;
  const canSend = (value.trim().length > 0 || hasFile) && !isTooLong;
  const showsAttach = canAttach && !isEditing && onFileChange !== undefined;
  const problem = isTooLong
    ? t('tooLong', { max: MESSAGE_MAX })
    : fileProblem
      ? t(fileProblem)
      : null;
  const sendLabel = isEditing ? t('save') : t('send');
  // Edits and captions keep the mentions they had: only a new message of words names people.
  const mentions = useMentionPicker({
    candidates: isEditing || hasFile ? NO_CANDIDATES : mentionCandidates,
    value,
    onChange,
    inputRef,
  });

  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, MAX_HEIGHT)}px`;
  }, [value, inputRef]);

  // A reply or edit bar, a file, an error or more lines make it taller.
  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form || !onHeightChange) return undefined;
    onHeightChange(form.offsetHeight);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => onHeightChange(form.offsetHeight));
    observer.observe(form);
    return () => observer.disconnect();
  }, [onHeightChange]);

  const send = () => {
    if (!canSend) return;
    setFileProblem(null);
    const text = value.trim();
    const named = mentions.isEnabled ? mentions.mentionsFor(text) : [];
    mentions.reset();
    onSend(text, named);
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className={cn(
        'flex flex-col gap-1 border-t border-line bg-surface px-3 pt-2 md:px-5 md:py-3',
        'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:pb-[calc(8px+env(safe-area-inset-bottom))]',
      )}
    >
      {hasFile && file && onFileChange ? (
        <ComposerFile
          key={`${file.file.name}-${file.file.size}-${file.file.lastModified}`}
          picked={file}
          onRemove={() => {
            onFileChange(null);
            focusWithoutKeyboard(inputRef.current);
          }}
        />
      ) : null}
      {context ? (
        <div
          key={`${context.kind}-${context.title}-${context.text}`}
          className="flex animate-enter items-center gap-3 rounded-lg bg-subtle py-1.5 pr-1 pl-3"
        >
          <ShellIcon
            name={isEditing ? 'pencil' : 'reply'}
            size={16}
            className="shrink-0 text-icon-brand"
          />
          <div className="flex min-w-0 flex-1 flex-col border-l-[3px] border-action-primary pl-2.5">
            <p className="truncate text-caption font-semibold text-link">{context.title}</p>
            <p className="truncate text-body-sm text-fg-secondary">{context.text}</p>
          </div>
          <button
            type="button"
            onClick={context.onCancel}
            aria-label={isEditing ? t('cancelEdit') : t('cancelReply')}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 ease-out hover:bg-line focus-visible:shadow-focus focus-visible:outline-none max-md:size-11"
          >
            <ShellIcon name="x" size={16} />
          </button>
        </div>
      ) : null}
      <div className="relative flex items-end gap-2">
        {mentions.isOpen ? (
          <MentionSuggestions
            id={mentions.listboxId}
            optionId={mentions.optionId}
            suggestions={mentions.suggestions}
            activeIndex={mentions.activeIndex}
            onPick={mentions.pick}
            onHover={mentions.hover}
          />
        ) : null}
        {inviteHref && !isEditing ? (
          <Link
            href={inviteHref}
            aria-label={t('invite')}
            title={t('invite')}
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-lg border border-line-strong bg-surface text-icon-strong max-md:size-11 max-md:rounded-full max-md:border-0',
              'transition-[background-color,transform] duration-150 ease-out hover:bg-subtle active:scale-95',
              'focus-visible:shadow-focus focus-visible:outline-none',
            )}
          >
            <ShellIcon name="calendar" size={20} />
          </Link>
        ) : null}
        {showsAttach ? (
          <>
            <button
              type="button"
              onClick={() => pickerRef.current?.click()}
              aria-label={t('attach')}
              title={t('attach')}
              className={cn(
                'grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg border border-line-strong bg-surface text-icon-strong max-md:size-11 max-md:rounded-full max-md:border-0',
                'transition-[background-color,transform] duration-150 ease-out hover:bg-subtle active:scale-95',
                'focus-visible:shadow-focus focus-visible:outline-none',
              )}
            >
              <ShellIcon name="paperclip" size={20} />
            </button>
            <input
              ref={pickerRef}
              type="file"
              accept={ATTACHMENT_ACCEPT}
              tabIndex={-1}
              aria-hidden
              className="sr-only"
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                event.target.value = '';
                if (!chosen) return;
                const found = fileProblemOf(chosen);
                setFileProblem(found);
                if (found) return;
                onFileChange?.(pickFile(chosen));
                focusWithoutKeyboard(inputRef.current);
              }}
            />
          </>
        ) : null}
        <label className="sr-only" htmlFor={`${hintId}-box`}>
          {t('label', { name: recipient })}
        </label>
        <textarea
          id={`${hintId}-box`}
          ref={inputRef}
          rows={1}
          value={value}
          {...mentions.inputProps}
          onChange={(event) => {
            onChange(event.target.value);
            mentions.track(event.target);
          }}
          onSelect={(event) => mentions.track(event.currentTarget)}
          onBlur={mentions.close}
          onKeyDown={(event) => {
            if (mentions.onKeyDown(event)) return;
            if (event.key === 'Escape' && context) {
              event.preventDefault();
              context.onCancel();
              return;
            }
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send();
          }}
          placeholder={
            hasFile ? t('placeholderCaption') : isWide ? t('placeholder') : t('placeholderShort')
          }
          aria-describedby={problem ? errorId : isTouch ? undefined : hintId}
          aria-invalid={isTooLong || undefined}
          enterKeyHint={isEditing ? 'done' : 'send'}
          className={cn(
            'min-h-10 min-w-0 flex-1 resize-none rounded-lg border border-line bg-subtle px-4 py-2 text-body-md text-fg outline-none',
            'transition-[border-color,box-shadow,background-color] duration-150 ease-out placeholder:text-fg-tertiary',
            'focus:border-focus focus:bg-surface focus:shadow-focus',
            'max-md:min-h-11 max-md:rounded-[22px] max-md:py-2.5',
            isTooLong && 'border-danger',
          )}
        />
        <button
          type="submit"
          // Pressing Send leaves the keyboard as it was: up while writing, down otherwise.
          onMouseDown={keepFocus}
          disabled={!canSend}
          aria-label={sendLabel}
          className={cn(
            'flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-action-primary px-4 text-body-md font-medium text-on-brand',
            'hover:bg-action-primary-hover transition-[background-color,transform,opacity] duration-150 ease-out active:scale-95',
            'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
            'max-md:size-11 max-md:rounded-full max-md:px-0',
          )}
        >
          <ShellIcon name={isEditing ? 'check' : 'chev-right'} size={18} />
          <span className="max-md:sr-only">{sendLabel}</span>
        </button>
      </div>
      {problem ? (
        <FieldMessage id={errorId}>{problem}</FieldMessage>
      ) : isTouch ? null : (
        <p id={hintId} className="text-caption text-fg-tertiary max-md:sr-only">
          {context ? t(isEditing ? 'hintEdit' : 'hintReply') : t('hint')}
        </p>
      )}
    </form>
  );
}
