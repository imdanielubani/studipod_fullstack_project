'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';

import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { handleMenuKeyDown, useDropdown } from '@/features/app-shell/hooks/use-dropdown';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

export type PartnerAction = 'viewProfile' | 'schedule' | 'message' | 'remove' | 'block' | 'report';

const ITEMS: {
  action: PartnerAction;
  icon: ShellIconName;
  isDanger?: boolean;
  dividerBefore?: boolean;
}[] = [
  { action: 'viewProfile', icon: 'user' },
  { action: 'schedule', icon: 'calendar' },
  { action: 'message', icon: 'message' },
  { action: 'remove', icon: 'x', dividerBefore: true },
  { action: 'block', icon: 'alert', isDanger: true },
  { action: 'report', icon: 'info', isDanger: true },
];

type PartnerActionsMenuProps = {
  name: string;
  onAction: (action: PartnerAction) => void;
};

/**
 * The row's ⋯ menu (design "partner actions menu"): view, schedule and message, then the
 * ones that end things — remove, and block and report in red. The first item takes focus;
 * arrows, Home and End move; Escape and Tab return to the button. On phones the same items
 * come up in a centred popup with a close button, like every other popup.
 */
export function PartnerActionsMenu({ name, onAction }: PartnerActionsMenuProps) {
  const t = useTranslations('Partners');
  const { isOpen, toggle, close, triggerRef, panelRef, panelId } = useDropdown();
  const isWide = useMediaQuery(TABLET_UP);
  const sheetTitleId = useId();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // Chosen in the sheet: run once the sheet has gone, so the next popup gets the focus.
  const pendingRef = useRef<PartnerAction | null>(null);

  useEffect(() => {
    if (isOpen) panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [isOpen, panelRef]);

  const choose = (action: PartnerAction) => {
    // Focus goes back to ⋯ first, so a popup opened next returns there when it closes.
    close(true);
    onAction(action);
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={isWide ? toggle : () => setIsSheetOpen(true)}
        aria-haspopup={isWide ? 'menu' : 'dialog'}
        aria-expanded={isWide ? isOpen : undefined}
        aria-controls={isOpen ? panelId : undefined}
        aria-label={t('myPartners.actions', { name })}
        data-partner-actions={name}
        className={cn(
          'grid size-11 cursor-pointer place-items-center rounded-lg text-icon-strong md:size-9 md:border md:border-line',
          'transition-[background-color,border-color,transform] duration-150 ease-out hover:bg-subtle active:scale-95 md:hover:border-line-strong',
          'focus-visible:shadow-focus focus-visible:outline-none',
          isOpen && 'bg-subtle md:border-line-strong',
        )}
      >
        <ShellIcon name="more" size={18} />
      </button>

      {isWide && isOpen ? (
        <div
          ref={panelRef}
          id={panelId}
          role="menu"
          aria-label={t('myPartners.actions', { name })}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault();
              close(true);
              return;
            }
            handleMenuKeyDown(event);
          }}
          className="absolute top-full right-0 z-30 mt-2 flex w-[200px] origin-top-right animate-pop flex-col rounded-xl border border-line bg-surface p-1.5 shadow-elevation-md"
        >
          {ITEMS.map((item) => (
            <div key={item.action} className="contents">
              {item.dividerBefore ? <span role="separator" className="my-1 h-px bg-line" /> : null}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => choose(item.action)}
                className={cn(
                  'flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-body-sm',
                  'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none',
                  item.isDanger ? 'text-danger-fg' : 'text-fg',
                )}
              >
                <ShellIcon
                  name={item.icon}
                  size={16}
                  className={item.isDanger ? 'text-icon-danger' : 'text-icon-strong'}
                />
                {t(`actions.${item.action}`)}
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <Dialog
        open={isSheetOpen}
        labelledBy={sheetTitleId}
        onDismiss={() => setIsSheetOpen(false)}
        onClosed={() => {
          const action = pendingRef.current;
          pendingRef.current = null;
          if (action) onAction(action);
        }}
        contentClassName="gap-2"
      >
        <div className="flex items-center justify-between gap-3 pb-1 pl-1">
          <h2 id={sheetTitleId} className="min-w-0 truncate text-h4 font-semibold text-fg">
            {name}
          </h2>
          <button
            type="button"
            onClick={() => setIsSheetOpen(false)}
            aria-label={t('close')}
            className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:shadow-focus focus-visible:outline-none"
          >
            <Image
              src="/icons/onboarding/x-20-tertiary.svg"
              alt=""
              width={20}
              height={20}
              unoptimized
            />
          </button>
        </div>
        <ul className="flex flex-col">
          {ITEMS.map((item) => (
            <li
              key={item.action}
              className={cn(item.dividerBefore && 'mt-1 border-t border-line pt-1')}
            >
              <button
                type="button"
                onClick={() => {
                  pendingRef.current = item.action;
                  setIsSheetOpen(false);
                }}
                className={cn(
                  'flex h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-2 text-left text-body-md',
                  'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle',
                  item.isDanger ? 'text-danger-fg' : 'text-fg',
                )}
              >
                <ShellIcon
                  name={item.icon}
                  size={18}
                  className={item.isDanger ? 'text-icon-danger' : 'text-icon-strong'}
                />
                {t(`actions.${item.action}`)}
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
