import type { MouseEvent } from 'react';

/** Marks the parts of a full-screen viewer that are not its background. */
export const VIEWER_CONTENT = { 'data-viewer-content': '' } as const;

const CONTENT_SELECTOR = '[data-viewer-content], button, a, input, textarea, label';
const LAYER_SELECTOR = 'dialog, [role="dialog"], [role="menu"]';

/**
 * Whether a click landed on a viewer's dark background, around the photo or reel, on any
 * screen. Clicks on the media, its actions, the comments, any control, or on a popup opened
 * over the viewer never count.
 */
export function isBackdropClick(event: MouseEvent<HTMLElement>): boolean {
  if (event.button !== 0) return false;
  const target = event.target;
  if (!(target instanceof Element)) return false;
  if (target.closest(CONTENT_SELECTOR)) return false;
  // A popup or menu opened from inside the viewer is its own layer.
  const layer = target.closest(LAYER_SELECTOR);
  const viewerLayer = event.currentTarget.closest(LAYER_SELECTOR);
  return layer === viewerLayer;
}

/** Whether a click was on a button other than `allowed` (such as the sound button). */
export function isOtherButton(target: EventTarget, allowed: Element | null): boolean {
  const button = target instanceof Element ? target.closest('button') : null;
  return button !== null && button !== allowed;
}
