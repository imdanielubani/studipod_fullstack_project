import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are off, so Testing Library cannot register its own cleanup.
afterEach(() => {
  cleanup();
});

/**
 * jsdom has no matchMedia. Media queries match the tablet-and-up layout by default; a test
 * can set `globalThis.__mediaMatches = false` to render the phone layout. Touch-screen
 * queries (`pointer: coarse`, `hover: none`) answer `globalThis.__touchScreen` (a mouse by
 * default).
 */
declare global {
  var __mediaMatches: boolean | undefined;
  var __touchScreen: boolean | undefined;
}

const isTouchQuery = (query: string) => /pointer:\s*coarse|hover:\s*none/.test(query);

if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: isTouchQuery(query)
        ? (globalThis.__touchScreen ?? false)
        : (globalThis.__mediaMatches ?? true),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

afterEach(() => {
  globalThis.__mediaMatches = undefined;
  globalThis.__touchScreen = undefined;
});

// jsdom has no <dialog> modal support or scrollIntoView.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
}
if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView ??= function scrollIntoView() {};
}
