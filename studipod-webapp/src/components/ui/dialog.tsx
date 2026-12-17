'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';
import { raisesKeyboard } from '@/lib/utilities/focus';

type DialogProps = {
  open: boolean;
  labelledBy: string;
  describedBy?: string;
  /** Escape or a backdrop click. Omit while a request is running to keep it open. */
  onDismiss?: () => void;
  isAlert?: boolean;
  /**
   * After the closing animation, once the page is interactive again: the place to move focus
   * when the element that opened the dialog is gone (a removed list item).
   */
  onClosed?: () => void;
  /** Extra classes for the <dialog>, e.g. a wider popup: `md:w-[460px]`. */
  className?: string;
  /** Extra classes for the padded content wrapper, e.g. the sheet's bottom padding or gap. */
  contentClassName?: string;
  /**
   * A bottom sheet on phones instead of the centred card: for menus and pickers (a select's
   * list, the More menu, a row's actions), never for a popup that asks or confirms something.
   */
  isSheetOnPhone?: boolean;
  /** The sheet's grabber; Settings' sheets show their badge across the top instead. */
  hasGrabber?: boolean;
  children: ReactNode;
};

/**
 * Popup from the design: a centred card on every screen, on the 60% overlay. Tablet and
 * desktop: 440px wide (radius 16, 24px padding, 20px gap, extra-large elevation). Phones:
 * 16px from the screen edges (20px padding, 16px gap), scrolling inside when taller than the
 * screen. Menus and pickers can ask for a bottom sheet with a grabber on phones instead
 * (`isSheetOnPhone`: top radius 24, 12px by 20px padding). Built on the native <dialog>, so
 * focus trapping, the inert page and focus return come from the browser.
 *
 * Motion: the popup fades and grows in from 96% (200ms) and the sheet slides up on the
 * drawer curve (260ms); both leave the way they came, faster, before the dialog closes.
 */
export function Dialog({
  open,
  labelledBy,
  describedBy,
  onDismiss,
  onClosed,
  isAlert,
  className,
  contentClassName,
  isSheetOnPhone = false,
  hasGrabber = true,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onClosedRef = useRef(onClosed);
  useEffect(() => {
    onClosedRef.current = onClosed;
  });
  // Content stays mounted while the closing animation plays, then the dialog closes.
  const [isClosing, setIsClosing] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setIsClosing(!open);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        // Children can't focus before the dialog is shown; mark the field to focus instead.
        // Touch screens: a text field only takes focus when tapped (no keyboard on open), so
        // focus rests on the dialog itself and screen readers still start inside it.
        const target = dialog.querySelector<HTMLElement>('[data-autofocus]');
        if (target && !raisesKeyboard(target)) target.focus();
        else if (target || raisesKeyboard(document.activeElement)) dialog.focus();
      }
      return undefined;
    }
    if (!dialog.open) return undefined;
    // Wait for the dialog's own exit animation (not its children's, which may loop).
    const animations = dialog.getAnimations?.() ?? [];
    let cancelled = false;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (cancelled) return;
      dialog.close();
      setIsClosing(false);
      onClosedRef.current?.();
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const isVisible = open || isClosing;

  return (
    <dialog
      ref={dialogRef}
      role={isAlert ? 'alertdialog' : 'dialog'}
      tabIndex={-1}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss?.();
      }}
      data-closing={isClosing || undefined}
      className={cn(
        'backdrop:bg-overlay focus:outline-none',
        'open:backdrop:animate-in open:backdrop:animation-duration-200 open:backdrop:fade-in-0',
        'data-closing:backdrop:animate-out data-closing:backdrop:duration-150 data-closing:backdrop:fade-out-0',
        !isSheetOnPhone
          ? [
              // Phones: a centred card 16px from the edges that fades and grows in from 96%.
              'fixed inset-0 m-auto h-fit max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-none overflow-y-auto rounded-2xl bg-surface p-0 shadow-elevation-xl',
              'open:animate-in open:ease-out open:animation-duration-200 open:fade-in-0 open:zoom-in-96',
              'data-closing:animate-out data-closing:duration-150 data-closing:ease-out data-closing:fade-out-0 data-closing:fill-mode-forwards data-closing:zoom-out-96',
            ]
          : [
              // Phones: bottom sheet that slides up from the bottom edge and leaves the same way.
              'fixed inset-x-0 top-auto bottom-0 m-0 max-h-[calc(100dvh-24px)] w-full max-w-none overflow-y-auto rounded-t-2xl bg-surface p-0 shadow-elevation-xl',
              'open:animate-in open:ease-drawer open:animation-duration-260 open:slide-in-from-bottom',
              'data-closing:animate-out data-closing:duration-180 data-closing:ease-out data-closing:fill-mode-forwards data-closing:slide-out-to-bottom',
            ],
        // Tablet and desktop: centred popup that fades and grows in from 96%.
        'md:inset-0 md:m-auto md:h-fit md:w-[440px] md:rounded-xl',
        'md:open:ease-out md:open:animation-duration-200 md:open:fade-in-0 md:open:slide-in-from-bottom-0 md:open:zoom-in-96',
        'md:open:backdrop:duration-200',
        'md:data-closing:duration-150 md:data-closing:fade-out-0 md:data-closing:slide-out-to-bottom-0 md:data-closing:zoom-out-96',
        'md:data-closing:backdrop:duration-150',
        className,
      )}
    >
      {isVisible ? (
        // Padding lives here, not on <dialog>, so only a click on the backdrop itself closes it.
        <div
          className={cn(
            'flex flex-col gap-4 md:gap-5 md:p-6',
            isSheetOnPhone ? 'px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]' : 'p-5',
            contentClassName,
          )}
        >
          {isSheetOnPhone && hasGrabber ? (
            <span aria-hidden className="mx-auto h-1 w-10 rounded-[2px] bg-line-strong md:hidden" />
          ) : null}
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
