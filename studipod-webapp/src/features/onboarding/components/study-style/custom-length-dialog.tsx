'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { IconBadge } from '@/components/ui/icon-badge';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { CUSTOM_SESSION_RANGE } from '../../api';

const WHOLE_NUMBER = /^\d{1,3}$/;

/** Whole minutes in range, or null. */
export function parseCustomMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER.test(trimmed)) return null;
  const minutes = Number(trimmed);
  return minutes >= CUSTOM_SESSION_RANGE.min && minutes <= CUSTOM_SESSION_RANGE.max
    ? minutes
    : null;
}

type CustomLengthDialogProps = {
  open: boolean;
  /** The current custom length, shown in the field when the popup opens. */
  initialMinutes: number | null;
  onCancel: () => void;
  onSave: (minutes: number) => void;
  /**
   * Settings (design "custom session length (sheet)"): on phones a bottom sheet with the clock
   * in a band across the top and Cancel and Save side by side.
   */
  isSheetOnPhone?: boolean;
};

/**
 * "Custom session length" (design Study style / Custom length). Tablet and desktop: a 460px
 * popup with the clock badge, Cancel then Save. Phones: a centred card with Save above Cancel.
 * The field takes whole minutes from 5 to 180; Save checks it and shows the error until the
 * value is fixed.
 */
export function CustomLengthDialog({
  open,
  initialMinutes,
  onCancel,
  onSave,
  isSheetOnPhone = false,
}: CustomLengthDialogProps) {
  const t = useTranslations('Onboarding.StudyStyle.Custom');
  const isWide = useMediaQuery(TABLET_UP);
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
  const range = { min: CUSTOM_SESSION_RANGE.min, max: CUSTOM_SESSION_RANGE.max };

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
      className="md:w-[460px]"
      isSheetOnPhone={isSheetOnPhone}
      hasGrabber={false}
      contentClassName={isSheetOnPhone ? 'max-md:gap-5 max-md:p-6' : undefined}
    >
      {isWide ? (
        <IconBadge icon="/icons/onboarding/clock-22-brand.svg" size="sm" tone="brand" />
      ) : isSheetOnPhone ? (
        <span
          aria-hidden
          className="flex h-11 w-full shrink-0 items-center justify-center rounded-full bg-brand-soft"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 22px icon */}
          <img src="/icons/onboarding/clock-22-brand.svg" alt="" width={22} height={22} />
        </span>
      ) : null}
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
              'flex h-12 w-full items-center gap-2 rounded-md border bg-subtle px-4 transition-[border-color,box-shadow,background-color] duration-150 ease-out md:h-11',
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
              className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary"
            />
            <span aria-hidden className="shrink-0 text-body-md text-fg-secondary">
              {t('unit')}
            </span>
          </div>
          {isInvalid ? (
            <FieldMessage id={messageId}>{t('error', range)}</FieldMessage>
          ) : (
            <FieldMessage id={messageId} tone="neutral" className="animate-none">
              {t('hint', range)}
            </FieldMessage>
          )}
        </div>
        {isSheetOnPhone && !isWide ? (
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onCancel} className="h-11">
              {t('cancel')}
            </Button>
            <Button type="button" onClick={submit} className="h-11">
              {t('save')}
            </Button>
          </div>
        ) : (
          <DialogActions>
            <Button type="button" variant="secondary" onClick={onCancel}>
              {t('cancel')}
            </Button>
            <Button type="button" onClick={submit}>
              {t('save')}
            </Button>
          </DialogActions>
        )}
      </div>
    </Dialog>
  );
}
