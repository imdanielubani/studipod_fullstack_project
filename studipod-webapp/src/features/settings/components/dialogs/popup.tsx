'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { useSampleRequest } from '../settings-ui';

type PopupProps = {
  open: boolean;
  title: ReactNode;
  /** Grey line under the title. */
  description?: ReactNode;
  /** Small grey line between title and description, e.g. "Step 1 of 2 · scan the code". */
  eyebrow?: ReactNode;
  /** Escape, the backdrop or ×; left out while a request runs so it stays open. */
  onDismiss?: () => void;
  onClosed?: () => void;
  isAlert?: boolean;
  /** Tablet and desktop width; 440px by default. */
  width?: 'md' | 'lg';
  children?: ReactNode;
};

/**
 * Settings popup (design "… (popup)" and "… (sheet)"): a centred card on tablet and desktop,
 * a bottom sheet on phones (24px padding, no grabber), with the title, an optional grey line
 * and a close button, then the content and actions.
 */
export function Popup({
  open,
  title,
  description,
  eyebrow,
  onDismiss,
  onClosed,
  isAlert,
  width = 'md',
  children,
}: PopupProps) {
  const t = useTranslations('Settings.Common');
  const titleId = useId();
  const descriptionId = useId();
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      onDismiss={onDismiss}
      onClosed={onClosed}
      isAlert={isAlert}
      className={cn(width === 'lg' ? 'md:w-[480px]' : 'md:w-[440px]')}
      isSheetOnPhone
      hasGrabber={false}
      contentClassName="max-md:px-6 max-md:pt-6 max-md:pb-[max(24px,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            {title}
          </h2>
          {eyebrow ? <p className="text-body-sm text-fg-secondary">{eyebrow}</p> : null}
          {description ? (
            <p id={descriptionId} className="text-body-md text-fg-secondary">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          disabled={!onDismiss}
          aria-label={t('close')}
          className={cn(
            '-mt-1 -mr-2 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-icon',
            'transition-colors duration-150 ease-out hover:bg-subtle hover:text-icon-strong',
            'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          <ShellIcon name="x" size={18} />
        </button>
      </div>
      {children}
    </Dialog>
  );
}

type PopupFormProps = {
  onSubmit: () => void;
  cancelLabel: string;
  submitLabel: string;
  submittingLabel?: string;
  isSubmitting: boolean;
  isSubmitDisabled?: boolean;
  tone?: 'primary' | 'danger';
  onCancel: () => void;
  /** Focus Cancel first, so Enter never confirms something destructive by accident. */
  isCancelFirst?: boolean;
  submitIcon?: ReactNode;
  children?: ReactNode;
};

/** The popup's form: its fields, then Cancel and the action, side by side on the right. */
export function PopupForm({
  onSubmit,
  cancelLabel,
  submitLabel,
  submittingLabel,
  isSubmitting,
  isSubmitDisabled = false,
  tone = 'primary',
  onCancel,
  isCancelFirst = false,
  submitIcon,
  children,
}: PopupFormProps) {
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!isSubmitting) onSubmit();
      }}
      className="flex flex-col gap-4 md:gap-5"
    >
      {children}
      <div className="flex justify-end gap-3">
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={isSubmitting}
          data-autofocus={isCancelFirst || undefined}
          className="max-md:h-11"
        >
          {cancelLabel}
        </Button>
        <Button
          type="submit"
          variant={tone}
          size="md"
          isLoading={isSubmitting}
          loadingLabel={submittingLabel}
          disabled={isSubmitDisabled}
          className="gap-1.5 max-md:h-11"
        >
          {isSubmitting ? null : submitIcon}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

type ConfirmPopupProps = {
  open: boolean;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'primary' | 'danger';
  onCancel: () => void;
  /** Runs once the sample request has finished. */
  onConfirm: () => void;
  onClosed?: () => void;
};

/** A yes-or-no popup (log out a device, disconnect, unblock): Cancel is focused first. */
export function ConfirmPopup({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  onCancel,
  onConfirm,
  onClosed,
}: ConfirmPopupProps) {
  const { isBusy, run } = useSampleRequest();
  return (
    <Popup
      open={open}
      title={title}
      description={description}
      onDismiss={isBusy ? undefined : onCancel}
      onClosed={onClosed}
      isAlert
    >
      <PopupForm
        onSubmit={() => run(onConfirm)}
        onCancel={onCancel}
        cancelLabel={cancelLabel}
        submitLabel={confirmLabel}
        isSubmitting={isBusy}
        tone={tone}
        isCancelFirst
      />
    </Popup>
  );
}

/** Keeps the last value while a popup plays its closing animation. */
export function useLastValue<T>(value: T | null): T | null {
  const [shown, setShown] = useState(value);
  if (value !== null && value !== shown) setShown(value);
  return value ?? shown;
}
