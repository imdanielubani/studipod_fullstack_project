'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { handleMenuKeyDown, useDropdown } from '@/features/app-shell/hooks/use-dropdown';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

export type ProfileMenuItem<TAction extends string> = {
  id: TAction;
  label: string;
  icon: ShellIconName;
  isDanger?: boolean;
  dividerBefore?: boolean;
};

type ProfileMenuProps<TAction extends string> = {
  /** Accessible name of the trigger and the menu ("More options for Chidi Okafor"). */
  label: string;
  items: readonly ProfileMenuItem<TAction>[];
  onSelect: (action: TAction) => void;
  /** Which edge of the trigger the menu lines up with on tablet and desktop. */
  align?: 'start' | 'end';
  triggerClassName: string;
  /** What the trigger shows (⋯, or "Following" with its chevron). */
  children: ReactNode;
  /** A heading over the phone sheet's rows (design "Following (sheet)": the person's name). */
  sheetTitle?: string;
};

const ROW = cn(
  'flex w-full cursor-pointer items-center gap-3 rounded-lg text-left text-body-md transition-colors duration-150 ease-out',
  'focus-visible:shadow-focus focus-visible:outline-none',
);

/**
 * A profile's menus (design "More menu", "Following menu", "More (sheet)"): a 200px menu under
 * the button on tablet and desktop (radius 12, 38px rows, red rows for report and block, a
 * line before them), a bottom sheet with 54px rows on phones. Arrow keys, Home and End move
 * through the menu; Escape returns to the button.
 */
export function ProfileMenu<TAction extends string>({
  label,
  items,
  onSelect,
  align = 'end',
  triggerClassName,
  children,
  sheetTitle,
}: ProfileMenuProps<TAction>) {
  const isWide = useMediaQuery(TABLET_UP);
  const { isOpen, toggle, close, triggerRef, panelRef, panelId } = useDropdown();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (isOpen) panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [isOpen, panelRef]);

  const choose = (action: TAction) => {
    close(true);
    setIsSheetOpen(false);
    onSelect(action);
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup={isWide ? 'menu' : 'dialog'}
        aria-expanded={isOpen || isSheetOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => (isWide ? toggle() : setIsSheetOpen(true))}
        className={triggerClassName}
      >
        {children}
      </button>

      {isOpen ? (
        <div
          ref={panelRef}
          id={panelId}
          role="menu"
          aria-label={label}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close(true);
              return;
            }
            handleMenuKeyDown(event);
          }}
          className={cn(
            'absolute top-full z-30 mt-1.5 flex w-[200px] origin-top animate-pop flex-col rounded-xl border border-line bg-surface p-1.5 shadow-elevation-lg',
            align === 'end' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item) => (
            <div key={item.id} className="contents">
              {item.dividerBefore ? <span aria-hidden className="my-1 h-px bg-line" /> : null}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => choose(item.id)}
                className={cn(
                  ROW,
                  'h-[38px] px-2.5',
                  item.isDanger ? 'text-danger-fg hover:bg-danger-bg' : 'text-fg hover:bg-subtle',
                )}
              >
                <ShellIcon
                  name={item.icon}
                  size={16}
                  className={item.isDanger ? 'text-icon-danger' : 'text-icon'}
                />
                {item.label}
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <Dialog
        open={isSheetOpen}
        labelledBy={titleId}
        onDismiss={() => setIsSheetOpen(false)}
        isSheetOnPhone
        contentClassName="gap-1"
      >
        <h2 id={titleId} className="sr-only">
          {label}
        </h2>
        {sheetTitle ? (
          <p aria-hidden className="pb-2 text-h4 font-semibold text-fg">
            {sheetTitle}
          </p>
        ) : null}
        <ul className="flex flex-col">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col">
              {item.dividerBefore ? <span aria-hidden className="my-1 h-px bg-line" /> : null}
              <button
                type="button"
                onClick={() => choose(item.id)}
                className={cn(
                  ROW,
                  'h-[54px] px-1 active:bg-subtle',
                  item.isDanger ? 'text-danger-fg' : 'text-fg',
                )}
              >
                <ShellIcon
                  name={item.icon}
                  size={20}
                  className={item.isDanger ? 'text-icon-danger' : 'text-icon-strong'}
                />
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
