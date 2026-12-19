'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { useKeyboardInset } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { SUPPORT_REPLY_MAX } from '../../../api';
import { ScreenshotPicker } from './ticket-parts';

/**
 * The reply box: up to 2000 characters with a counter, an optional screenshot and Send.
 * Phones: it stays at the foot of the screen and rides on top of the on-screen keyboard
 * while the conversation scrolls behind it. What's written stays after a failed send.
 */
export function TicketReply({
  onSend,
  notice,
}: {
  /** Resolves true once the reply is sent (the box then empties). */
  onSend: (message: string, file: File | null) => Promise<boolean>;
  /** A line above the box, e.g. "Reply by 26 Dec 2026 to reopen it." */
  notice?: string | null;
}) {
  const t = useTranslations('Help.Tickets');
  const fieldId = useId();
  const countId = useId();
  const keyboard = useKeyboardInset();
  const [message, setMessage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [hasTried, setHasTried] = useState(false);
  const error = hasTried && !message.trim() ? t('replyRequired') : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setHasTried(true);
    if (!message.trim() || isBusy) return;
    setIsBusy(true);
    const isSent = await onSend(message.trim(), file);
    setIsBusy(false);
    if (!isSent) return;
    setMessage('');
    setFile(null);
    setHasTried(false);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      aria-label={t('replyTitle')}
      style={keyboard > 0 ? { bottom: keyboard } : undefined}
      className={cn(
        'flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:p-5',
        'max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:rounded-none max-md:border-x-0 max-md:border-b-0',
        'max-md:px-4 max-md:pt-3 max-md:pb-[max(12px,env(safe-area-inset-bottom))]',
      )}
    >
      {notice ? (
        <p className="flex items-start gap-2 text-body-sm text-fg-secondary">
          <ShellIcon name="info" size={16} className="mt-px shrink-0 text-icon-brand" />
          {notice}
        </p>
      ) : null}
      <label htmlFor={fieldId} className="sr-only">
        {t('replyLabel')}
      </label>
      <textarea
        id={fieldId}
        rows={3}
        maxLength={SUPPORT_REPLY_MAX}
        placeholder={t('replyPlaceholder')}
        value={message}
        disabled={isBusy}
        aria-invalid={error ? true : undefined}
        aria-describedby={countId}
        onChange={(event) => setMessage(event.target.value)}
        className={cn(
          'max-h-48 min-h-[72px] w-full resize-y rounded-md border bg-surface px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary max-md:min-h-[56px] max-md:resize-none',
          'transition-[border-color,box-shadow] duration-150 ease-out',
          error
            ? 'border-danger focus:shadow-focus-danger'
            : 'border-line-strong focus:border-focus focus:shadow-focus',
        )}
      />
      <div className="flex items-start gap-3">
        {error ? <FieldMessage>{error}</FieldMessage> : null}
        <p id={countId} className="ml-auto shrink-0 text-caption text-fg-tertiary tabular-nums">
          {message.length} / {SUPPORT_REPLY_MAX}
        </p>
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="min-w-0 md:flex-1">
          <ScreenshotPicker file={file} onChange={setFile} isDisabled={isBusy} />
        </div>
        <Button
          type="submit"
          size="md"
          isLoading={isBusy}
          loadingLabel={t('sending')}
          className="gap-1.5 max-md:h-12"
        >
          {isBusy ? null : <ShellIcon name="send" size={16} />}
          {t('send')}
        </Button>
      </div>
    </form>
  );
}
