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
import { createPortal } from 'react-dom';

import { useDismiss } from '@/hooks/use-dismiss';
import { cn } from '@/lib/utils';

const DEFAULT_GAP_PX = 4;
const EDGE_PX = 8;

type Placement = { top: number; left: number; maxHeight: number };

/**
 * Panel under (or above) its trigger, rendered into the page body at a fixed
 * position so table rows and scrolling containers never clip or offset it.
 * Its right edge lines up with the trigger's. Escape, a click outside,
 * scrolling the page or resizing closes it. Arrow keys move between
 * `[role^="menuitem"]` items.
 */
export function Popover({
  triggerLabel,
  triggerClassName,
  triggerContent,
  width,
  gap = DEFAULT_GAP_PX,
  alignInset = 0,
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
  /** Space between the trigger and the panel in px. */
  gap?: number;
  /** Moves the panel's right edge this many px inside the trigger's. */
  alignInset?: number;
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
    setPlacement(null);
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
      Math.max(EDGE_PX, rect.right - alignInset - width),
      window.innerWidth - width - EDGE_PX,
    );
    setPlacement({
      left: Math.max(EDGE_PX, left),
      top: opensUp
        ? Math.max(EDGE_PX, rect.top - gap - Math.min(panelHeight, spaceAbove))
        : rect.bottom + gap,
      maxHeight: Math.max(160, opensUp ? spaceAbove : spaceBelow),
    });
  }, [isOpen, width, gap, alignInset]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const dismiss = () => {
      setIsOpen(false);
      setPlacement(null);
    };
    // Scrolling inside the panel (a long list) keeps it open.
    const dismissOnScroll = (event: Event) => {
      if (event.target instanceof Node && panelRef.current?.contains(event.target)) return;
      dismiss();
    };
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismissOnScroll, true);
    return () => {
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismissOnScroll, true);
    };
  }, [isOpen]);

  // Focus the chosen or first item once the panel is placed (hidden panels can't take focus).
  const isPlaced = placement !== null;
  useEffect(() => {
    if (!isOpen || !isPlaced) return;
    panelRef.current
      ?.querySelector<HTMLElement>('[aria-checked="true"], [role^="menuitem"], input')
      ?.focus({ preventScroll: true });
  }, [isOpen, isPlaced]);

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
    else if (event.key === 'Tab') {
      setIsOpen(false);
      setPlacement(null);
    }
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
        onClick={() => (isOpen ? close() : setIsOpen(true))}
        className={triggerClassName}
      >
        {triggerContent}
      </button>
      {isOpen
        ? createPortal(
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
                'fixed z-50 flex flex-col gap-0.5 overflow-y-auto rounded-lg border border-line bg-surface p-1.5 shadow-elevation-lg',
                // Measured off-screen first; it appears and animates only once it sits by
                // its trigger. The duration is the animation's only (duration-* would also
                // transition top and left, sliding it in from the measuring position).
                placement
                  ? 'origin-top-right animate-in ease-ui-out animation-duration-150 fade-in-0 zoom-in-95'
                  : 'invisible',
                className,
              )}
            >
              {children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export const MENU_ITEM_CLASS = cn(
  'flex min-h-9 w-full shrink-0 items-center gap-3 rounded-md px-3 py-2 text-left text-body-md text-fg transition-colors',
  'hover:bg-subtle focus:bg-subtle focus:outline-none',
  'disabled:cursor-not-allowed disabled:text-fg-disabled',
);
