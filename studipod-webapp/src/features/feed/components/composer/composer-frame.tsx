'use client';

import type { ReactNode } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

export type FrameWidth = 'post' | 'wide';

const WIDTH_CLASS: Readonly<Record<FrameWidth, string>> = {
  post: 'md:w-[600px]',
  wide: 'md:w-[min(820px,calc(100%-32px))]',
};

type ComposerDialogProps = {
  open: boolean;
  labelledBy: string;
  width: FrameWidth;
  onDismiss?: () => void;
  onClosed?: () => void;
  /** Phone pages with a dark background (Crop and size, the reel editor). */
  isDarkOnPhone?: boolean;
  children: ReactNode;
};

/**
 * The New post and New reel frame: a popup on tablet and desktop (600px, or 820px for crop
 * and reels; radius 16, 24px padding) and a full-screen page on phones, with its own top bar.
 * Built on the shared Dialog, so focus stays inside, Escape asks to leave and focus returns
 * to what opened it.
 */
export function ComposerDialog({
  open,
  labelledBy,
  width,
  onDismiss,
  onClosed,
  isDarkOnPhone = false,
  children,
}: ComposerDialogProps) {
  return (
    <Dialog
      open={open}
      labelledBy={labelledBy}
      onDismiss={onDismiss}
      onClosed={onClosed}
      className={cn(
        'max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:rounded-none max-md:shadow-none',
        isDarkOnPhone && 'max-md:bg-[#0b1220]',
        WIDTH_CLASS[width],
      )}
      contentClassName="gap-0 p-0 md:gap-0 md:p-0 max-md:min-h-full"
    >
      {children}
    </Dialog>
  );
}

type IconButtonProps = {
  icon: ShellIconName;
  label: string;
  onClick: () => void;
  className?: string;
  size?: number;
};

export function IconButton({ icon, label, onClick, className, size = 20 }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'grid size-10 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:size-9',
        className,
      )}
    >
      <ShellIcon name={icon} size={size} />
    </button>
  );
}

/** Small text action in the phone top bar ("Next"), brand coloured. */
export function BarTextButton({
  children,
  onClick,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'h-10 cursor-pointer rounded-md px-3 text-body-md font-medium text-link transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:bg-transparent',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Phone top bar: 56px, white, hairline under it; stays put while the page scrolls. */
export const PHONE_BAR =
  'max-md:sticky max-md:top-0 max-md:z-10 max-md:h-14 max-md:border-b max-md:border-line max-md:bg-surface max-md:px-2';
