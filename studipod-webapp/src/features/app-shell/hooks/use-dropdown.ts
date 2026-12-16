import { useCallback, useEffect, useId, useRef, useState } from 'react';

/**
 * Open state for a top-bar dropdown (user menu, notifications). It closes on Escape (focus
 * returns to the trigger; an Escape already handled by a menu inside it is left alone), on a press or focus outside the trigger and panel, and when
 * another dropdown opens. Toggling the trigger closes it too.
 */
export function useDropdown<TTrigger extends HTMLElement = HTMLButtonElement>() {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<TTrigger>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const close = useCallback((returnFocus = false) => {
    setIsOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // A modal on top (search, Log out) handles its own Escape first, and a menu inside the
      // panel (a notification's ⋯) closes on its own Escape and marks it handled.
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      close(true);
    };
    // Tabbing out of the trigger and panel closes the dropdown.
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [isOpen, close]);

  return {
    isOpen,
    toggle: () => setIsOpen((value) => !value),
    close,
    triggerRef,
    panelRef,
    panelId,
  };
}

/**
 * Arrow keys, Home and End move focus between a menu's items (WAI-ARIA menu pattern).
 * Attach to the element with `role="menu"`.
 */
export function handleMenuKeyDown(event: React.KeyboardEvent<HTMLElement>): void {
  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      ':is([role="menuitem"], [role="menuitemradio"]):not([aria-disabled])',
    ),
  );
  if (items.length === 0) return;
  const index = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  const next: Record<string, number> = {
    ArrowDown: index >= last ? 0 : index + 1,
    ArrowUp: index <= 0 ? last : index - 1,
    Home: 0,
    End: last,
  };
  const target = next[event.key];
  if (target === undefined) return;
  event.preventDefault();
  items[target]?.focus();
}
