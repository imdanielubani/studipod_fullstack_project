'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useLayoutEffect, type RefObject } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { MESSAGE_MAX } from '../lib/sample-messages';

type ComposerProps = {
  /** Who the message goes to ("Message to Sarah Kelly"). */
  recipient: string;
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  /** Groups have no one-to-one invitation from here. */
  canInvite: boolean;
  /** The message box, so the thread can put the cursor back after sending. */
  inputRef: RefObject<HTMLTextAreaElement | null>;
};

/** Tallest the message box grows before it scrolls (five lines). */
const MAX_HEIGHT = 120;

/**
 * Writing a message (design "Composer"). Tablet and desktop: Invite to a session, the message
 * box, Send and the keyboard hint. Phones: pinned to the bottom of the screen with a rounded
 * box and a round Send. Enter sends, Shift + Enter starts a new line; the box grows with
 * what's written up to five lines.
 */
export function Composer({
  recipient,
  value,
  onChange,
  onSend,
  canInvite,
  inputRef,
}: ComposerProps) {
  const t = useTranslations('Messages.composer');
  const hintId = useId();
  const isWide = useMediaQuery(TABLET_UP);
  const errorId = useId();
  const isTooLong = value.length > MESSAGE_MAX;
  const canSend = value.trim().length > 0 && !isTooLong;

  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, MAX_HEIGHT)}px`;
  }, [value, inputRef]);

  const send = () => {
    if (!canSend) return;
    onSend(value.trim());
  };

  return (
    <form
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
      <div className="flex items-end gap-2">
        {canInvite ? (
          <Link
            href={SHELL_ROUTES.sessions}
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
        <label className="sr-only" htmlFor={`${hintId}-box`}>
          {t('label', { name: recipient })}
        </label>
        <textarea
          id={`${hintId}-box`}
          ref={inputRef}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send();
          }}
          placeholder={isWide ? t('placeholder') : t('placeholderShort')}
          aria-describedby={isTooLong ? errorId : hintId}
          aria-invalid={isTooLong || undefined}
          enterKeyHint="send"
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
          disabled={!canSend}
          aria-label={t('send')}
          className={cn(
            'flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-action-primary px-4 text-body-md font-medium text-on-brand',
            'hover:bg-action-primary-hover transition-[background-color,transform,opacity] duration-150 ease-out active:scale-95',
            'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
            'max-md:size-11 max-md:rounded-full max-md:px-0',
          )}
        >
          <ShellIcon name="chev-right" size={18} />
          <span className="max-md:sr-only">{t('send')}</span>
        </button>
      </div>
      {isTooLong ? (
        <FieldMessage id={errorId}>{t('tooLong', { max: MESSAGE_MAX })}</FieldMessage>
      ) : (
        <p id={hintId} className="text-caption text-fg-tertiary max-md:sr-only">
          {t('hint')}
        </p>
      )}
    </form>
  );
}
