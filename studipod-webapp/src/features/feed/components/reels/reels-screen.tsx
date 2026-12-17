'use client';

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utilities/cn';

import { useIsClient } from './reel-hooks';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keys typed into a field, or pressed inside a popup, belong to that field or popup. */
export function isOwnedKey(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement;
  return (
    event.defaultPrevented ||
    !!target.closest('dialog, [role="menu"]') ||
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  );
}

type ReelsScreenProps = {
  label: string;
  /** Screen-wide keys (arrows, space, Escape) that a field or popup did not handle. */
  onKeyDown: (event: KeyboardEvent) => void;
  className?: string;
  children: ReactNode;
};

/**
 * The full-screen dark layer reels play on (design: "a dark background with no app chrome").
 * It sits over the app shell, attached to the page body so the shell's layers cannot cover
 * it, keeps the page behind from scrolling, keeps Tab inside it, and fades in (200ms).
 */
export function ReelsScreen({ label, onKeyDown, className, children }: ReelsScreenProps) {
  const isClient = useIsClient();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isClient) return undefined;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    rootRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = previous;
    };
  }, [isClient]);

  if (!isClient) return null;

  const trapTab = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || (event.target as HTMLElement).closest('dialog')) return;
    const focusable = [...(rootRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
      (element) => element.getClientRects().length > 0,
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(event) => {
        trapTab(event);
        if (event.key !== 'Tab' && !isOwnedKey(event)) onKeyDown(event);
      }}
      className={cn(
        'fixed inset-0 z-50 animate-fade-in overflow-hidden bg-[#0b1120] text-white focus:outline-none',
        'md:bg-[radial-gradient(ellipse_70%_60%_at_50%_45%,#1e293b_0%,#0f172a_55%,#0b1120_100%)]',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}
