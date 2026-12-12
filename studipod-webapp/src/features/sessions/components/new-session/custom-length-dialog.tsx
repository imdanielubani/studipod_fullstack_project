'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useBookingRules } from '../../lib/sessions-store';
import { parseCustomMinutes } from './new-session-data';

type CustomLengthDialogProps = {
  open: boolean;
  /** The current custom length, shown in the field when the popup opens. */
  initialMinutes: number | null;
  onCancel: () => void;
  onSave: (minutes: number) => void;
};

/**
 * "Custom session length", as in onboarding: whole minutes from 5 to 180, checked on Save.
 * Tablet and desktop: a 460px popup with the clock badge, Cancel then Save. Phones: a bottom
 * sheet with Save above Cancel.
 */
export function CustomLengthDialog({
  open,
  initialMinutes,
  onCancel,
  onSave,
}: CustomLengthDialogProps) {
  const t = useTranslations('Sessions.newSession.custom');
  const { customLength } = useBookingRules();
  const RANGE = { min: customLength.min, max: customLength.max };
  const titleId = useId();
  const bodyId = useId();
  const messageId = useId();
  const [text, setText] = useState(initialMinutes === null ? '' : String(initialMinutes));
  const [hasTriedSave, setHasTriedSave] = useState(false);
  // A new opening starts from the saved value again.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setText(initialMinutes === null ? '' : String(initialMinutes));
      setHasTriedSave(false);
    }
  }

  const minutes = parseCustomMinutes(text);
  const isInvalid = hasTriedSave && minutes === null;

  const submit = () => {
    setHasTriedSave(true);
    if (minutes !== null) onSave(minutes);
  };

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      isSheetOnPhone
      className="md:w-[460px]"
      contentClassName="pb-[max(24px,env(safe-area-inset-bottom))]"
    >
      <span
        aria-hidden
        className="hidden size-10 place-items-center rounded-full bg-brand-soft text-icon-brand md:grid"
      >
        <ShellIcon name="clock" size={20} />
      </span>
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body')}
        </p>
      </div>
      {/* Not a <form>: the popup sits inside the step's form. Enter in the field saves. */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div
            className={cn(
              'flex h-12 w-full items-center gap-2 rounded-md border bg-subtle px-4 transition-[border-color,box-shadow] duration-150 ease-out md:h-11',
              isInvalid
                ? 'border-danger focus-within:shadow-focus-danger'
                : 'border-line focus-within:border-focus focus-within:shadow-focus',
            )}
          >
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={3}
              value={text}
              onChange={(event) => setText(event.target.value.replace(/\D/g, ''))}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                submit();
              }}
              aria-labelledby={bodyId}
              aria-describedby={messageId}
              aria-invalid={isInvalid || undefined}
              data-autofocus
              className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none"
            />
            <span aria-hidden className="shrink-0 text-body-md text-fg-secondary">
              {t('unit')}
            </span>
          </div>
          {isInvalid ? (
            <FieldMessage id={messageId}>{t('error', RANGE)}</FieldMessage>
          ) : (
            <FieldMessage id={messageId} tone="neutral" className="animate-none">
              {t('hint', RANGE)}
            </FieldMessage>
          )}
        </div>
        <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end [&>button]:w-full md:[&>button]:w-auto">
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button type="button" onClick={submit}>
            {t('save')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
