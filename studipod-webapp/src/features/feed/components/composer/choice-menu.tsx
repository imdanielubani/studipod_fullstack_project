'use client';

import { useEffect, useId, useRef, type KeyboardEvent, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

export type ChoiceItem = {
  id: string;
  icon: ShellIconName;
  /** Icon tile colours, e.g. the red video tile in "Add to your post". */
  iconClassName?: string;
  title: string;
  body?: string;
  isSelected?: boolean;
};

type ChoiceMenuProps = {
  open: boolean;
  title: string;
  /** Desktop popovers show the title as a small caps label ("ADD TO YOUR POST"), or not at all. */
  showTitleOnDesktop?: boolean;
  items: readonly ChoiceItem[];
  onSelect: (id: string) => void;
  onClose: () => void;
  /** Gets focus back when the menu closes. */
  anchorRef: RefObject<HTMLElement | null>;
  cancelLabel?: string;
  className?: string;
};

/**
 * "Who can see it" and "Add to your post": a popover under its button on tablet and desktop
 * (white, radius 12, large elevation) and a bottom sheet on phones. Arrow keys move between
 * choices, Escape or a click outside closes it.
 */
export function ChoiceMenu(props: ChoiceMenuProps) {
  const isTabletUp = useMediaQuery(TABLET_UP);
  return isTabletUp ? <ChoicePopover {...props} /> : <ChoiceSheet {...props} />;
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === 'ArrowDown'
      ? index + 1
      : event.key === 'ArrowUp'
        ? index - 1
        : event.key === 'Home'
          ? 0
          : -2;
  if (event.key === 'End') {
    event.preventDefault();
    items.at(-1)?.focus();
    return;
  }
  if (next === -2) return;
  event.preventDefault();
  items[(next + items.length) % items.length]?.focus();
}

function ChoiceRows({
  items,
  onSelect,
  isRadio,
}: {
  items: readonly ChoiceItem[];
  onSelect: (id: string) => void;
  isRadio: boolean;
}) {
  return items.map((item) => (
    <button
      key={item.id}
      type="button"
      role={isRadio ? 'menuitemradio' : 'menuitem'}
      aria-checked={isRadio ? !!item.isSelected : undefined}
      data-selected={item.isSelected || undefined}
      onClick={() => onSelect(item.id)}
      className={cn(
        'flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none',
        item.isSelected && 'bg-brand-soft hover:bg-brand-soft',
      )}
    >
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-md text-icon-strong',
          item.iconClassName,
        )}
      >
        <ShellIcon name={item.icon} size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-md font-medium text-fg">{item.title}</span>
        {item.body ? <span className="text-caption text-fg-secondary">{item.body}</span> : null}
      </span>
      {item.isSelected ? (
        <ShellIcon name="check" size={18} className="mt-2 text-icon-brand" />
      ) : null}
    </button>
  ));
}

function ChoicePopover({
  open,
  title,
  showTitleOnDesktop,
  items,
  onSelect,
  onClose,
  anchorRef,
  className,
}: ChoiceMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isRadio = items.some((item) => item.isSelected !== undefined);

  useEffect(() => {
    if (!open) return undefined;
    const menu = menuRef.current;
    const first =
      menu?.querySelector<HTMLElement>('[data-selected]') ??
      menu?.querySelector<HTMLElement>('[role^="menuitem"]');
    first?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu?.contains(target) && !anchorRef.current?.contains(target)) onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, onClose, anchorRef]);

  if (!open) return null;

  const close = () => {
    onClose();
    anchorRef.current?.focus();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={showTitleOnDesktop ? undefined : title}
      aria-labelledby={showTitleOnDesktop ? titleId : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          // Closes the menu only, not the post behind it.
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
        if (event.key === 'Tab') onClose();
        moveFocus(event);
      }}
      className={cn(
        'absolute z-30 flex w-[320px] origin-top-left animate-pop flex-col gap-0.5 rounded-xl border border-line bg-surface p-1.5 shadow-elevation-lg',
        className,
      )}
    >
      {showTitleOnDesktop ? (
        <p
          id={titleId}
          className="px-3 pt-1.5 pb-1 text-caption font-medium tracking-wide text-fg-tertiary uppercase"
        >
          {title}
        </p>
      ) : null}
      <ChoiceRows items={items} onSelect={onSelect} isRadio={isRadio} />
    </div>
  );
}

function ChoiceSheet({ open, title, items, onSelect, onClose, cancelLabel }: ChoiceMenuProps) {
  const titleId = useId();
  const isRadio = items.some((item) => item.isSelected !== undefined);
  return (
    <Dialog open={open} labelledBy={titleId} onDismiss={onClose} isSheetOnPhone>
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {title}
      </h2>
      <div
        role="menu"
        aria-labelledby={titleId}
        onKeyDown={moveFocus}
        className="-mx-2 flex flex-col gap-1"
      >
        <ChoiceRows items={items} onSelect={onSelect} isRadio={isRadio} />
      </div>
      {cancelLabel ? (
        <Button variant="secondary" fullWidth onClick={onClose}>
          {cancelLabel}
        </Button>
      ) : null}
    </Dialog>
  );
}
