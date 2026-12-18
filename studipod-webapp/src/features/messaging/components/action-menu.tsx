'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import type { IntentHandlers } from '@/features/app-shell/hooks/use-prefetch-on-intent';
import { handleMenuKeyDown, useDropdown } from '@/features/app-shell/hooks/use-dropdown';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { TOUCH_SCREEN_QUERY } from '@/lib/utilities/focus';

export type ActionMenuItem<TAction extends string> = {
  id: TAction;
  label: string;
  icon: ShellIconName;
  isDanger?: boolean;
  dividerBefore?: boolean;
  /** Starts loading what the action opens when the row is touched, hovered or focused. */
  intent?: IntentHandlers;
};

/** A row of emojis above the actions (a message's reactions). */
export type ReactionPicker = {
  options: readonly string[];
  /** Your reaction now; choosing it again takes it away. */
  selected: string | null;
  onReact: (emoji: string | null) => void;
};

type ActionMenuProps<TAction extends string> = {
  /** Accessible name of the button and the menu ("Conversation options"). */
  label: string;
  /** Phones: the popup's title (the conversation's name, "Message from Ben Turner"). */
  title: string;
  /** Phones: the message quoted at the top of the popup. */
  quote?: string;
  items: readonly ActionMenuItem<TAction>[];
  onSelect: (action: TAction) => void;
  /** The ⋯ button's look; the menu itself is the same everywhere. */
  triggerClassName?: string;
  /** Open the popup from outside (a long press on the message, on any touch screen). */
  isPopupOpen?: boolean;
  onPopupOpenChange?: (isOpen: boolean) => void;
  /** Which edge of the ⋯ the menu lines up with: end (default) or start. */
  align?: 'start' | 'end';
  /** Called when the menu opens or closes (a message keeps its ⋯ showing meanwhile). */
  onOpenChange?: (isOpen: boolean) => void;
  reactions?: ReactionPicker;
  children?: ReactNode;
};

const PANEL_WIDTH = 220;
const GAP = 6;
/** Space kept clear at the screen's bottom edge before the menu opens upwards instead. */
const EDGE = 16;

/**
 * A ⋯ button with its actions (design "conversation menu", "message actions (hover)").
 * Tablet and desktop: a 220px menu (radius 12, 8px padding, 38px rows, red rows for the ones
 * that end something) held to the button with fixed positioning, so a scrolling thread can't
 * clip it; it opens upwards near the bottom of the screen and closes on scroll. The first item
 * takes focus; arrows, Home and End move; Escape and Tab return to the button.
 * Phones: the same actions in a centred popup with a close button. Touch tablets keep the
 * menu for the ⋯ and use the popup for a press and hold.
 */
export function ActionMenu<TAction extends string>({
  label,
  title,
  quote,
  items,
  onSelect,
  triggerClassName,
  isPopupOpen,
  onPopupOpenChange,
  align = 'end',
  onOpenChange,
  reactions,
}: ActionMenuProps<TAction>) {
  const t = useTranslations('Messages');
  const isWide = useMediaQuery(TABLET_UP);
  // Touch tablets have no hover for the ⋯: a press and hold opens the popup there too.
  const isTouch = useMediaQuery(TOUCH_SCREEN_QUERY);
  const hasPopup = !isWide || isTouch;
  const { isOpen, toggle, close, triggerRef, panelRef, panelId } = useDropdown();
  const [ownPopupOpen, setOwnPopupOpen] = useState(false);
  const popupOpen = isPopupOpen ?? ownPopupOpen;
  const setPopupOpen = (next: boolean) => {
    if (onPopupOpenChange) onPopupOpenChange(next);
    else setOwnPopupOpen(next);
  };
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });
  useEffect(() => {
    onOpenChangeRef.current?.(isOpen || popupOpen);
  }, [isOpen, popupOpen]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();
    const height = panel.offsetHeight;
    const fitsBelow = rect.bottom + GAP + height <= window.innerHeight - EDGE;
    const left = align === 'start' ? rect.left : rect.right - PANEL_WIDTH;
    setPosition({
      top: fitsBelow ? rect.bottom + GAP : Math.max(EDGE, rect.top - GAP - height),
      left: Math.min(Math.max(EDGE, left), window.innerWidth - EDGE - PANEL_WIDTH),
    });
  }, [isOpen, align, triggerRef, panelRef]);

  // The first item takes focus once the menu is placed: while it is still hidden for
  // measuring, the browser can't focus anything in it.
  const isPlaced = isOpen && position !== null;
  useEffect(() => {
    if (!isPlaced) return;
    panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [isPlaced, panelRef]);

  /** Escape closes only this menu (not a dropdown it sits in, like the bell's panel). */
  const closeOnEscape = (event: React.KeyboardEvent<HTMLElement>): boolean => {
    if (event.key !== 'Escape' || !isOpen) return false;
    // Marked handled, so the dropdowns' own Escape listeners leave it alone.
    event.preventDefault();
    event.stopPropagation();
    close(true);
    return true;
  };

  // The menu is held to the button: scrolling the thread or resizing closes it.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onMove = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      close();
    };
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [isOpen, close, panelRef]);

  const choose = (action: TAction) => {
    // Focus goes back to ⋯ first, so a popup opened next returns there when it closes.
    close(true);
    onSelect(action);
  };
  const react = (emoji: string) => {
    if (!reactions) return;
    close(true);
    reactions.onReact(reactions.selected === emoji ? null : emoji);
  };
  const reactionRow =
    reactions && isWide ? (
      <ReactionRow
        picker={reactions}
        onReact={react}
        label={(emoji) => t('reactions.react', { emoji })}
        isMenu
      />
    ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={
          isWide
            ? () => {
                setPosition(null);
                toggle();
              }
            : () => setPopupOpen(true)
        }
        onKeyDown={closeOnEscape}
        aria-haspopup={isWide ? 'menu' : 'dialog'}
        aria-expanded={isWide ? isOpen : undefined}
        aria-controls={isOpen ? panelId : undefined}
        aria-label={label}
        className={cn(
          'grid shrink-0 cursor-pointer place-items-center text-icon-strong',
          'transition-[background-color,border-color,opacity,transform] duration-150 ease-out active:scale-95',
          'focus-visible:shadow-focus focus-visible:outline-none',
          isOpen && 'bg-subtle',
          triggerClassName,
        )}
      >
        <ShellIcon name="more" size={18} />
      </button>

      {isWide && isOpen ? (
        <div
          ref={panelRef}
          id={panelId}
          role="menu"
          aria-label={label}
          onKeyDown={(event) => {
            if (closeOnEscape(event)) return;
            if (event.key === 'Tab') {
              event.preventDefault();
              close(true);
              return;
            }
            handleMenuKeyDown(event);
          }}
          style={{
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            width: PANEL_WIDTH,
            visibility: position ? 'visible' : 'hidden',
          }}
          className={cn(
            'fixed z-40 flex animate-pop flex-col rounded-xl border border-line bg-surface p-2 shadow-elevation-md [animation-duration:180ms]',
            align === 'start' ? 'origin-top-left' : 'origin-top-right',
          )}
        >
          {reactionRow}
          {reactionRow ? <span role="separator" className="my-1 h-px bg-line" /> : null}
          {items.map((item) => (
            <div key={item.id} className="contents">
              {item.dividerBefore ? <span role="separator" className="my-1 h-px bg-line" /> : null}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                {...item.intent}
                onClick={() => choose(item.id)}
                className={cn(
                  'flex h-[38px] w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-body-md',
                  'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none',
                  item.isDanger ? 'text-danger-fg' : 'text-fg',
                )}
              >
                <ShellIcon
                  name={item.icon}
                  size={18}
                  className={item.isDanger ? 'text-icon-danger' : 'text-icon-strong'}
                />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {hasPopup ? (
        <ActionPopup
          open={popupOpen}
          onOpenChange={setPopupOpen}
          title={title}
          quote={quote}
          items={items}
          onSelect={onSelect}
          reactions={reactions}
          onReturnFocus={() => triggerRef.current?.focus()}
        />
      ) : null}
    </>
  );
}

type ActionPopupProps<TAction extends string> = {
  open: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** The popup's title (the conversation's name, "Message from Ben Turner"). */
  title: string;
  /** A message quoted under the title. */
  quote?: string;
  items: readonly ActionMenuItem<TAction>[];
  /** Runs once the popup has gone, so a popup it opens next gets the focus. */
  onSelect: (action: TAction) => void;
  reactions?: ReactionPicker;
  /** Closed without choosing: where focus goes back to (the ⋯, the held row). */
  onReturnFocus?: () => void;
};

/**
 * The actions in a centred popup with a close button: the ⋯ on phones, and a press and hold
 * (a message on phones, a conversation in the list on any touch screen). Focus moves to the
 * popup itself, never to a text field, so no on-screen keyboard rises.
 */
export function ActionPopup<TAction extends string>({
  open,
  onOpenChange,
  title,
  quote,
  items,
  onSelect,
  reactions,
  onReturnFocus,
}: ActionPopupProps<TAction>) {
  const t = useTranslations('Messages');
  const titleId = useId();
  // Chosen in the popup: run once it has gone, so the next popup gets the focus.
  const pendingRef = useRef<(() => void) | null>(null);
  const runAfterClose = (run: () => void) => {
    pendingRef.current = run;
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={() => onOpenChange(false)}
      onClosed={() => {
        const run = pendingRef.current;
        pendingRef.current = null;
        if (run) run();
        else onReturnFocus?.();
      }}
      contentClassName="gap-2"
    >
      <div className="flex items-center justify-between gap-3 pb-1 pl-1">
        <h2 id={titleId} className="min-w-0 truncate text-h4 font-semibold text-fg">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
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
      {quote ? (
        <p className="mb-1 line-clamp-3 rounded-lg bg-canvas px-3 py-2.5 text-body-sm text-fg-secondary">
          “{quote}”
        </p>
      ) : null}
      {reactions ? (
        <ReactionRow
          picker={reactions}
          onReact={(emoji) =>
            runAfterClose(() => reactions.onReact(reactions.selected === emoji ? null : emoji))
          }
          label={(emoji) => t('reactions.react', { emoji })}
          isMenu={false}
        />
      ) : null}
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.id} className={cn(item.dividerBefore && 'mt-1 border-t border-line pt-1')}>
            <button
              type="button"
              {...item.intent}
              onClick={() => runAfterClose(() => onSelect(item.id))}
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
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/**
 * The emojis on offer, your current one ringed. In the tablet and desktop menu each is a
 * menu item (arrows move through them with the actions); on phones, plain buttons.
 */
function ReactionRow({
  picker,
  onReact,
  label,
  isMenu,
}: {
  picker: ReactionPicker;
  onReact: (emoji: string) => void;
  label: (emoji: string) => string;
  isMenu: boolean;
}) {
  return (
    <div className={cn('flex items-center justify-between', isMenu ? 'px-1 pb-1' : 'pb-1')}>
      {picker.options.map((emoji) => {
        const isSelected = picker.selected === emoji;
        return (
          <button
            key={emoji}
            type="button"
            role={isMenu ? 'menuitemradio' : undefined}
            aria-checked={isMenu ? isSelected : undefined}
            aria-pressed={isMenu ? undefined : isSelected}
            tabIndex={isMenu ? -1 : undefined}
            aria-label={label(emoji)}
            onClick={() => onReact(emoji)}
            className={cn(
              'grid cursor-pointer place-items-center rounded-full text-[20px] leading-none',
              'transition-[background-color,transform] duration-150 ease-out hover:bg-subtle active:scale-90',
              'focus-visible:bg-subtle focus-visible:shadow-focus focus-visible:outline-none',
              'motion-reduce:transition-none motion-reduce:active:scale-100',
              isMenu ? 'size-8' : 'size-11',
              isSelected && 'bg-brand-soft hover:bg-brand-soft',
            )}
          >
            <span aria-hidden>{emoji}</span>
          </button>
        );
      })}
    </div>
  );
}
