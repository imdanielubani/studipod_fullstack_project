'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { cn } from '@/lib/utilities/cn';

export type CommentMenuItem = { label: string; isDanger?: boolean; onSelect: () => void };

type CommentMenuProps = {
  /** Accessible name of the ⋯ button ("More options for Sarah Kelly’s comment"). */
  label: string;
  items: readonly CommentMenuItem[];
};

/**
 * A comment's ⋯ menu (design "Reel/Comments", Menu states): a small white card under the
 * dots with Copy text and Report comment, or Delete comment on yours. It grows in from 96%
 * (the shared pop), closes on Escape, a choice or a click elsewhere, and arrow keys move
 * between the items.
 */
export function CommentMenu({ label, items }: CommentMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!isOpen) return undefined;
    itemRefs.current[0]?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    buttonRef.current?.focus();
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const index = itemRefs.current.findIndex((item) => item === document.activeElement);
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowDown') itemRefs.current[(index + 1) % items.length]?.focus();
    else if (event.key === 'ArrowUp')
      itemRefs.current[(index - 1 + items.length) % items.length]?.focus();
    else if (event.key === 'Tab') setIsOpen(false);
    else return;
    if (event.key !== 'Tab') {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={() => setIsOpen((value) => !value)}
        className="grid h-5 w-6 cursor-pointer place-items-center rounded-sm text-fg-secondary transition-colors duration-150 ease-out hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
      >
        <span aria-hidden className="flex gap-[2px]">
          <span className="size-[3px] rounded-full bg-current" />
          <span className="size-[3px] rounded-full bg-current" />
          <span className="size-[3px] rounded-full bg-current" />
        </span>
      </button>
      {isOpen ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className="absolute top-[calc(100%+6px)] left-[-12px] z-10 flex w-[188px] origin-top-left animate-pop flex-col rounded-xl border border-line bg-surface py-1.5 shadow-elevation-lg"
        >
          {items.map((item, index) => (
            <button
              key={item.label}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close();
                item.onSelect();
              }}
              className={cn(
                'flex h-10 cursor-pointer items-center px-4 text-left text-body-md transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none',
                item.isDanger ? 'text-[#e11d48]' : 'text-fg',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
