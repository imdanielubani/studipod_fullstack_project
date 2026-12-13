/**
 * Touch screens (phones, tablets): a finger is the main pointer, or nothing can hover.
 * There, focusing a text field from code raises the on-screen keyboard, so fields only take
 * focus when the person taps them.
 */
export const TOUCH_SCREEN_QUERY = '(pointer: coarse), (hover: none)';

export function isTouchScreen(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(TOUCH_SCREEN_QUERY).matches;
}

/** Input types that never bring up a keyboard. */
const KEYBOARDLESS_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/** A field that raises the on-screen keyboard when it has focus. */
export function isTextEntry(element: Element | null | undefined): boolean {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) return !KEYBOARDLESS_INPUTS.has(element.type);
  return element instanceof HTMLElement && element.isContentEditable === true;
}

/** Focusing this element from code would bring up the on-screen keyboard. */
export function raisesKeyboard(element: Element | null | undefined): boolean {
  return isTextEntry(element) && isTouchScreen();
}

/**
 * Focuses an element from code, except a text field on a touch screen (unless it already has
 * focus): the keyboard only rises when the person taps the field. Buttons, lists and headings
 * always take focus. Returns whether focus moved there.
 */
export function focusWithoutKeyboard(
  element: HTMLElement | null | undefined,
  options?: FocusOptions,
): boolean {
  if (!element) return false;
  if (document.activeElement !== element && raisesKeyboard(element)) return false;
  element.focus(options);
  return true;
}

/**
 * Keeps focus where it is when a button is pressed: a Send or Clear button next to a field
 * leaves the keyboard up (or down) as it was. Use on the button's `onMouseDown`.
 */
export function keepFocus(event: { preventDefault: () => void }): void {
  event.preventDefault();
}
