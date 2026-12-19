'use client';

import type { ReactNode } from 'react';

import { Note } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type AsyncConfirmPopupProps = {
  open: boolean;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: string;
  confirmingLabel?: string;
  cancelLabel: string;
  tone?: 'primary' | 'danger';
  /** The request is running: the popup can't be dismissed. */
  isBusy: boolean;
  /** Why the last try failed, shown above the buttons. */
  problem?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  onClosed?: () => void;
  /** Extra choices above the buttons, such as a checkbox. */
  children?: ReactNode;
};

/**
 * A yes-or-no popup whose answer is a real request (log out a device, disconnect): Cancel is
 * focused first, and it stays open, busy, until the server answers.
 */
export function AsyncConfirmPopup({
  open,
  title,
  description,
  confirmLabel,
  confirmingLabel,
  cancelLabel,
  tone = 'primary',
  isBusy,
  problem,
  onCancel,
  onConfirm,
  onClosed,
  children,
}: AsyncConfirmPopupProps) {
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
        onSubmit={onConfirm}
        onCancel={onCancel}
        cancelLabel={cancelLabel}
        submitLabel={confirmLabel}
        submittingLabel={confirmingLabel}
        isSubmitting={isBusy}
        tone={tone}
        isCancelFirst
      >
        {children}
        {problem ? (
          <Note tone="warning" icon="alert">
            <span role="alert">{problem}</span>
          </Note>
        ) : null}
      </PopupForm>
    </Popup>
  );
}
