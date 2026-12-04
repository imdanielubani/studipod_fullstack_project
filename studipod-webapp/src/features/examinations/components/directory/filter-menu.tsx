'use client';

import { useEffect, type ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { handleMenuKeyDown, useDropdown } from '@/features/app-shell/hooks/use-dropdown';
import { cn } from '@/lib/utilities/cn';

export type FilterOption<TValue extends string> = {
  value: TValue;
  label: string;
  /** Shown before the label, e.g. a flag. */
  leading?: ReactNode;
};

type FilterMenuProps<TValue extends string> = {
  /** "Category:" — the grey half of the button. */
  prefix: string;
  /** Name of the menu for screen readers ("Category"). */
  menuLabel: string;
  options: readonly FilterOption<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
  /** Which edge the menu lines up with; the right-hand filter opens leftwards. */
  align?: 'start' | 'end';
  className?: string;
};

/**
 * Filter button with a single-choice menu (design "Dropdown/Category", "Dropdown/Country"):
 * a 300px panel 8px under the button with 38px rows and a tick on the chosen one. The
 * chosen row takes focus on open; arrows, Home and End move; Escape returns to the button.
 */
export function FilterMenu<TValue extends string>({
  prefix,
  menuLabel,
  options,
  value,
  onChange,
  align = 'start',
  className,
}: FilterMenuProps<TValue>) {
  const { isOpen, toggle, close, triggerRef, panelRef, panelId } = useDropdown();
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!isOpen) return;
    const panel = panelRef.current;
    const checked = panel?.querySelector<HTMLElement>('[aria-checked="true"]');
    (checked ?? panel?.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus();
  }, [isOpen, panelRef]);

  const choose = (next: TValue) => {
    onChange(next);
    close(true);
  };

  return (
    <div className={cn('relative min-w-0', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        onKeyDown={(event) => {
          if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !isOpen) {
            event.preventDefault();
            toggle();
          }
        }}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        className={cn(
          'flex h-11 w-full min-w-0 cursor-pointer items-center gap-1 rounded-[10px] border border-line bg-surface px-3 text-body-sm md:h-10 md:w-auto md:px-3.5',
          'transition-[background-color,border-color,transform] duration-150 ease-out hover:border-line-strong hover:bg-subtle active:scale-[0.98]',
          'focus-visible:shadow-focus focus-visible:outline-none',
          isOpen && 'border-line-strong',
        )}
      >
        <span className="shrink-0 text-fg-secondary">{prefix}</span>
        <span className="truncate font-medium text-fg">{selected?.label}</span>
        <ShellIcon
          name="chev"
          size={16}
          className={cn(
            'ml-auto shrink-0 text-icon-strong transition-transform duration-200 ease-out md:ml-0',
            isOpen && 'rotate-180',
          )}
        />
      </button>

      {isOpen ? (
        <div
          ref={panelRef}
          id={panelId}
          role="menu"
          aria-label={menuLabel}
          onKeyDown={(event) => {
            // Tab leaves a menu: close it and hand focus back to its button.
            if (event.key === 'Tab') {
              event.preventDefault();
              close(true);
              return;
            }
            handleMenuKeyDown(event);
          }}
          className={cn(
            'absolute top-full z-30 mt-2 flex w-[min(300px,calc(100vw-32px))] animate-pop flex-col gap-0.5 rounded-xl border border-line bg-surface p-2 shadow-elevation-md',
            align === 'end' ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
          )}
        >
          {options.map((option) => {
            const isChecked = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                tabIndex={-1}
                aria-checked={isChecked}
                onClick={() => choose(option.value)}
                className={cn(
                  'flex h-[38px] w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-body-md text-fg',
                  'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none',
                  isChecked && 'bg-brand-soft hover:bg-brand-soft focus-visible:bg-brand-soft',
                )}
              >
                {option.leading}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {isChecked ? (
                  <ShellIcon name="check" size={18} className="shrink-0 animate-pop text-fg" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
