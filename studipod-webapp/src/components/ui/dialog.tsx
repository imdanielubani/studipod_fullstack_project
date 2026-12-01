'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

type DialogProps = {
  open: boolean;
  labelledBy: string;
  describedBy?: string;
  /** Escape or a backdrop click. Omit while a request is running to keep it open. */
  onDismiss?: () => void;
  isAlert?: boolean;
  children: ReactNode;
};

/**
 * Popup from the design: centred 440px card (radius 16, 24px padding, 20px gap, extra-large
 * elevation) on tablet and desktop; a bottom sheet with a grabber (top radius 24, 12px by 20px padding,
 * 16px gap) on phones. Both sit on the 60% overlay. Built on the native <dialog>, so focus
 * trapping, the inert page and focus return come from the browser.
 */
export function Dialog({
  open,
  labelledBy,
  describedBy,
  onDismiss,
  isAlert,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      role={isAlert ? 'alertdialog' : 'dialog'}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss?.();
      }}
      className={cn(
        'backdrop:bg-overlay',
        // Phones: bottom sheet.
        'fixed inset-x-0 top-auto bottom-0 m-0 max-h-[calc(100dvh-24px)] w-full max-w-none overflow-y-auto rounded-t-2xl bg-surface p-0 shadow-elevation-xl',
        'open:animate-in open:duration-200 open:slide-in-from-bottom',
        // Desktop: centred popup.
        'md:inset-0 md:m-auto md:h-fit md:w-[440px] md:rounded-xl md:open:fade-in-0 md:open:slide-in-from-bottom-0 md:open:zoom-in-95',
      )}
    >
      {open ? (
        // Padding lives here, not on <dialog>, so only a click on the backdrop itself closes it.
        <div className="flex flex-col gap-4 px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:gap-5 md:p-6">
          <span aria-hidden className="mx-auto h-1 w-10 rounded-[2px] bg-line-strong md:hidden" />
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

/** Dialog actions: right-aligned [Cancel] [Primary] on tablet and desktop; stacked, primary first, on phones. */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end [&>button]:w-full md:[&>button]:w-auto">
      {children}
    </div>
  );
}
