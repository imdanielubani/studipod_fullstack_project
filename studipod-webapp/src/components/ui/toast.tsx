'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { toast as sonner, Toaster as SonnerToaster } from 'sonner';

type ToastContent = {
  title: ReactNode;
  description?: ReactNode;
  /** Showing a toast with the same id replaces the previous one. */
  id?: string;
  /** Accessible name of the close button. */
  dismissLabel: string;
  /** A link under the text that undoes or follows up ("Undo", "Unblock"); it closes the toast. */
  action?: { label: string; onClick: () => void };
};

const SUCCESS_DURATION_MS = 5_000;

type ToastCardProps = Omit<ToastContent, 'id'> & { onDismiss: () => void };

/**
 * Toast/success from the design: 380px, white, 1px border, radius 12, 12px by 16px
 * padding, large elevation, green check-circle, 14/20 title, 13/18 body, close icon.
 */
function ToastCard({ title, description, dismissLabel, action, onDismiss }: ToastCardProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex w-full items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-elevation-lg md:w-[380px]"
    >
      <Image
        src="/icons/ui/check-circle-20-success.svg"
        alt=""
        width={20}
        height={20}
        unoptimized
        className="size-5 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body-md font-medium text-fg">{title}</p>
        {description ? <p className="text-body-sm text-fg-secondary">{description}</p> : null}
        {action ? (
          <button
            type="button"
            onClick={() => {
              action.onClick();
              onDismiss();
            }}
            className="w-fit cursor-pointer rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissLabel}
        className="-m-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded-sm focus-visible:shadow-focus focus-visible:outline-none"
      >
        <Image src="/icons/ui/x-16.svg" alt="" width={16} height={16} unoptimized />
      </button>
    </div>
  );
}

/** Transient confirmation. Use an inline Alert for problems the candidate must act on. */
export const notify = {
  success: ({ id, ...content }: ToastContent) =>
    sonner.custom(
      (toastId) => <ToastCard {...content} onDismiss={() => sonner.dismiss(toastId)} />,
      { id, duration: SUCCESS_DURATION_MS },
    ),
  dismiss: (id?: string | number) => sonner.dismiss(id),
};

/** Toast viewport: top-right, 32px from the edges on tablet and desktop, 16px on phones. */
export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      offset={32}
      mobileOffset={16}
      visibleToasts={3}
      gap={12}
      toastOptions={{ unstyled: true, className: 'w-full md:w-[380px]' }}
    />
  );
}
