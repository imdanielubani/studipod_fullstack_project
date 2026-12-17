'use client';

import { useId, useLayoutEffect, useRef, type KeyboardEvent } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

export type MenuItem = {
  id: string;
  label: string;
  icon?: ShellIconName;
  isDanger?: boolean;
  /** A line above it, between the everyday actions and the safety ones. */
  hasDivider?: boolean;
  onSelect: () => void;
};

type ActionMenuProps = {
  open: boolean;
  /** Names the menu for screen readers ("Post options"). */
  label: string;
  items: readonly MenuItem[];
  onClose: () => void;
  /**
   * The button that opened it. Tablet and desktop: the menu drops down from it (design
   * "Post menu"). Without one, a centred list (design "Post options").
   */
  anchor?: HTMLElement | null;
  /** Centred lists, and phone sheets without a button to hang from, end with Cancel. */
  cancelLabel?: string;
};

const MENU_WIDTH = 240;
const GAP = 6;
const EDGE = 12;

/** Moves focus between the items with the arrow keys, Home and End. */
function onMenuKeyDown(event: KeyboardEvent<HTMLElement>) {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const index = items.indexOf(document.activeElement as HTMLElement);
  let next = -1;
  if (event.key === 'ArrowDown') next = (index + 1) % items.length;
  else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = items.length - 1;
  if (next < 0) return;
  event.preventDefault();
  items[next]?.focus();
}

function MenuRows({
  items,
  onClose,
  appearance,
}: {
  items: readonly MenuItem[];
  onClose: () => void;
  appearance: 'popover' | 'sheet' | 'centred';
}) {
  return (
    <>
      {items.map((item) => (
        <li
          key={item.id}
          role="none"
          className={cn(item.hasDivider && 'mt-1 border-t border-line pt-1')}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              item.onSelect();
            }}
            className={cn(
              'flex w-full cursor-pointer items-center gap-3 text-left transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
              appearance === 'popover' && 'h-10 rounded-md px-3 text-body-sm hover:bg-subtle',
              appearance === 'sheet' && 'h-12 rounded-lg px-2 text-body-lg active:bg-subtle',
              appearance === 'centred' && 'h-12 justify-center px-4 text-body-md hover:bg-subtle',
              item.isDanger ? 'text-danger-fg' : 'text-fg',
              appearance === 'centred' && item.isDanger && 'font-medium',
            )}
          >
            {item.icon && appearance !== 'centred' ? (
              <ShellIcon
                name={item.icon}
                size={appearance === 'sheet' ? 20 : 16}
                className={item.isDanger ? 'text-icon-danger' : 'text-icon-strong'}
              />
            ) : null}
            {item.label}
          </button>
        </li>
      ))}
    </>
  );
}

/**
 * A list of actions for a post or comment. Tablet and desktop: a 240px menu that drops down
 * from its ⋯ button (fades and grows from 96% at its corner, 150ms), or a centred list with
 * Cancel when there is no button to hang from. Phones: a bottom sheet. Built on <dialog>, so
 * it works over the post viewer too: focus stays inside, Escape and a click outside close it.
 */
export function ActionMenu({ open, label, items, onClose, anchor, cancelLabel }: ActionMenuProps) {
  const isTabletUp = useMediaQuery(TABLET_UP);
  if (isTabletUp && anchor) {
    return (
      <PopoverMenu open={open} label={label} items={items} onClose={onClose} anchor={anchor} />
    );
  }
  return (
    <ListMenu
      open={open}
      label={label}
      items={items}
      onClose={onClose}
      cancelLabel={isTabletUp || !anchor ? cancelLabel : undefined}
      isCentred={isTabletUp}
      hasIcons={!!anchor}
    />
  );
}

function ListMenu({
  open,
  label,
  items,
  onClose,
  cancelLabel,
  isCentred,
  hasIcons,
}: Omit<ActionMenuProps, 'anchor'> & { isCentred: boolean; hasIcons: boolean }) {
  const titleId = useId();
  const rows: readonly MenuItem[] = cancelLabel
    ? [...items, { id: 'cancel', label: cancelLabel, onSelect: () => undefined }]
    : items;
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      isSheetOnPhone
      className="md:w-[300px] md:overflow-hidden"
      contentClassName="gap-1 md:gap-0 md:p-0"
    >
      <h2 id={titleId} className="sr-only">
        {label}
      </h2>
      <ul
        role="menu"
        aria-labelledby={titleId}
        onKeyDown={onMenuKeyDown}
        className={cn(
          'flex flex-col',
          isCentred && '[&>li]:mt-0 [&>li]:pt-0 [&>li+li]:border-t [&>li+li]:border-line',
        )}
      >
        <MenuRows
          items={hasIcons ? rows : rows.map(({ icon: _icon, ...row }) => row)}
          onClose={onClose}
          appearance={isCentred ? 'centred' : 'sheet'}
        />
      </ul>
    </Dialog>
  );
}

function PopoverMenu({
  open,
  label,
  items,
  onClose,
  anchor,
}: Omit<ActionMenuProps, 'anchor'> & { anchor: HTMLElement }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!open) {
      if (dialog.open) dialog.close();
      return;
    }
    const rect = anchor.getBoundingClientRect();
    const left = Math.min(
      Math.max(EDGE, rect.right - MENU_WIDTH),
      window.innerWidth - MENU_WIDTH - EDGE,
    );
    dialog.style.left = `${left}px`;
    dialog.style.top = `${rect.bottom + GAP}px`;
    if (!dialog.open) dialog.showModal();
    // Opens upwards when there is no room below the button.
    const height = dialog.offsetHeight;
    if (rect.bottom + GAP + height > window.innerHeight - EDGE) {
      dialog.style.top = `${Math.max(EDGE, rect.top - GAP - height)}px`;
      dialog.style.transformOrigin = 'bottom right';
    } else {
      dialog.style.transformOrigin = 'top right';
    }
    dialog.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, anchor]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed m-0 w-[240px] overflow-visible bg-transparent p-0 backdrop:bg-transparent open:animate-in open:animation-duration-150 open:fade-in-0 open:zoom-in-96"
    >
      {open ? (
        <div className="rounded-xl border border-line bg-surface p-1.5 shadow-elevation-lg">
          <span id={titleId} className="sr-only">
            {label}
          </span>
          <ul
            role="menu"
            aria-labelledby={titleId}
            onKeyDown={onMenuKeyDown}
            className="flex flex-col"
          >
            <MenuRows items={items} onClose={onClose} appearance="popover" />
          </ul>
        </div>
      ) : null}
    </dialog>
  );
}
