'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { useDismiss } from '@/hooks/use-dismiss';
import { cn } from '@/lib/utils';

const GAP_PX = 4;
const EDGE_PX = 8;

type Placement = { top: number; left: number; maxHeight: number };

/**
 * Fixed-position panel under (or above) its trigger, so table rows and
 * scrolling containers never clip it. Escape, a click outside, scrolling or
 * resizing closes it. Arrow keys move between `[role^="menuitem"]` items.
 */
export function Popover({
  triggerLabel,
  triggerClassName,
  triggerContent,
  width,
  label,
  className,
  children,
}: {
  /** Accessible name of the trigger when its content is an icon. */
  triggerLabel?: string;
  triggerClassName: string;
  triggerContent: ReactNode;
  /** Panel width in px. */
  width: number;
  label: string;
  className?: string;
  /** Menu items; choosing any `[role^="menuitem"]` closes the panel. */
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const close = useCallback(() => {
    setIsOpen(false);
    triggerRef.current?.focus();
  }, []);
  useDismiss(isOpen, close, panelRef, [triggerRef]);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - EDGE_PX;
    const spaceAbove = rect.top - EDGE_PX;
    const panelHeight = panelRef.current?.scrollHeight ?? 0;
    const opensUp = panelHeight > spaceBelow && spaceAbove > spaceBelow;
    const left = Math.min(
      Math.max(EDGE_PX, rect.right - width),
      window.innerWidth - width - EDGE_PX,
    );
    setPlacement({
      left: Math.max(EDGE_PX, left),
      top: opensUp
        ? Math.max(EDGE_PX, rect.top - GAP_PX - Math.min(panelHeight, spaceAbove))
        : rect.bottom + GAP_PX,
      maxHeight: Math.max(160, opensUp ? spaceAbove : spaceBelow),
    });
  }, [isOpen, width]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const dismiss = () => setIsOpen(false);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    panelRef.current
      ?.querySelector<HTMLElement>('[aria-checked="true"], [role^="menuitem"], input')
      ?.focus();
    return () => {
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [isOpen]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]'),
    );
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const move = (next: number) => {
      event.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(items.length - 1);
    else if (event.key === 'Tab') setIsOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => setIsOpen((open) => !open)}
        className={triggerClassName}
      >
        {triggerContent}
      </button>
      {isOpen ? (
        <div
          ref={panelRef}
          id={panelId}
          role="menu"
          aria-label={label}
          onKeyDown={handleKeyDown}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('[role^="menuitem"]')) close();
          }}
          style={{
            width,
            top: placement?.top ?? -9999,
            left: placement?.left ?? -9999,
            maxHeight: placement?.maxHeight,
          }}
          className={cn(
            'fixed z-50 flex flex-col overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-elevation-lg',
            'animate-in duration-150 ease-ui-out fade-in-0 zoom-in-95',
            className,
          )}
        >
          {children}
        </div>
      ) : null}
    </>
  );
}

export const MENU_ITEM_CLASS = cn(
  'flex min-h-9 w-full shrink-0 items-center gap-3 rounded-md px-3 py-2 text-left text-body-md text-fg transition-colors',
  'hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none',
  'disabled:cursor-not-allowed disabled:text-fg-disabled',
);
