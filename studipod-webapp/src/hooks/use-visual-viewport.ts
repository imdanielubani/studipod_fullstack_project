import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';

import { useMediaQuery } from './use-media-query';

/** Where the visible part of the page is while the on-screen keyboard covers the rest. */
export type VisibleArea = { top: number; height: number };

/** The keyboard has to cover more than this before the layout moves (ignores toolbars). */
const KEYBOARD_MIN_PX = 80;

function visibleAreaNow(): VisibleArea | null {
  const viewport = window.visualViewport;
  // Zoomed in with two fingers: the visible area shrinks, but no keyboard is open.
  if (!viewport || viewport.scale > 1.01) return null;
  const covered = window.innerHeight - viewport.height;
  if (covered < KEYBOARD_MIN_PX) return null;
  return { top: Math.round(viewport.offsetTop), height: Math.round(viewport.height) };
}

/**
 * The part of the screen the on-screen keyboard leaves visible, or null when no keyboard is
 * open. Full-screen layers size themselves to it so a field at their bottom sits just above
 * the keyboard instead of behind it (phones and tablets; desktops never report one).
 */
export function useVisibleArea(isActive = true): VisibleArea | null {
  const [area, setArea] = useState<VisibleArea | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!isActive || !viewport) return undefined;
    const update = () =>
      setArea((current) => {
        const next = visibleAreaNow();
        if (current?.top === next?.top && current?.height === next?.height) return current;
        return next;
      });
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [isActive]);

  return isActive ? area : null;
}

/** Style for a full-screen layer's content box so it fits what the keyboard leaves visible. */
export function visibleAreaStyle(area: VisibleArea | null): CSSProperties | undefined {
  if (!area) return undefined;
  return { height: area.height, transform: `translateY(${area.top}px)` };
}

/** Phones and tablets held upright: the only layouts that shrink to fit above the keyboard. */
const PORTRAIT_COMPACT = '(max-width: 1023.98px) and (orientation: portrait)';

export type KeyboardLayout = {
  /** Upright phones and tablets: style for the layer so everything fits above the keyboard. */
  shrinkStyle: CSSProperties | undefined;
  /**
   * Landscape and desktop layouts: the media stays where it is, behind the keyboard, and
   * only the comments float in the part of the screen that is still visible.
   */
  floatArea: VisibleArea | null;
};

/** How a full-screen viewer makes room for the on-screen keyboard. */
export function useKeyboardLayout(isActive = true): KeyboardLayout {
  const area = useVisibleArea(isActive);
  const isPortraitCompact = useMediaQuery(PORTRAIT_COMPACT);
  return {
    shrinkStyle: isPortraitCompact ? visibleAreaStyle(area) : undefined,
    floatArea: isPortraitCompact ? null : area,
  };
}

type FloatBox = { left: number; width: number };

/**
 * Lifts a panel out of the layout and pins it to the visible part of the screen while the
 * keyboard is open, so its field sits on top of the keyboard. A hidden copy of the panel's
 * box keeps its place, so nothing else moves. `gap` is the space left above and below.
 */
export function useFloatAboveKeyboard(area: VisibleArea | null, gap = 0) {
  const spacerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<FloatBox | null>(null);

  useLayoutEffect(() => {
    const spacer = spacerRef.current;
    if (!area || !spacer) return;
    const rect = spacer.getBoundingClientRect();
    // Measured once the copy is in place, before the panel is painted outside the layout.
    setBox((current) =>
      current?.left === rect.left && current.width === rect.width
        ? current
        : { left: rect.left, width: rect.width },
    );
  }, [area]);

  const style: CSSProperties | undefined =
    area && box
      ? {
          position: 'fixed',
          zIndex: 40,
          margin: 0,
          top: area.top + gap,
          left: box.left,
          width: box.width,
          height: Math.max(0, area.height - gap * 2),
          minHeight: 0,
          maxHeight: 'none',
        }
      : undefined;
  return { isFloating: area !== null, spacerRef, style };
}

type PinnedBox = { left: number; width: number; height: number };

/**
 * Keeps a bar (a reply field) on top of the on-screen keyboard while everything else stays
 * where it was, behind the keyboard. For a layer moved down by `area.top` (so it doesn't
 * shift when the page scrolls to the field): the bar's `top` is measured from that layer.
 * The spacer keeps the bar's place so nothing above it moves; `pad` is the dark margin
 * around the bar while it rides on the keyboard.
 */
export function usePinAboveKeyboard(area: VisibleArea | null, pad = 12) {
  const spacerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<PinnedBox | null>(null);

  useLayoutEffect(() => {
    const spacer = spacerRef.current;
    if (!area || !spacer) return;
    const rect = spacer.getBoundingClientRect();
    setBox((current) =>
      current?.left === rect.left && current.width === rect.width && current.height === rect.height
        ? current
        : { left: rect.left, width: rect.width, height: rect.height },
    );
  }, [area]);

  if (!area || !box) return { spacerRef, spacerStyle: undefined, style: undefined };
  const spacerStyle: CSSProperties = { height: box.height };
  const style: CSSProperties = {
    position: 'fixed',
    zIndex: 30,
    top: area.height,
    left: box.left - pad,
    width: box.width + pad * 2,
    padding: pad,
    transform: 'translateY(-100%)',
    background: 'linear-gradient(to top, rgb(0 0 0 / 0.65), rgb(0 0 0 / 0.35))',
  };
  return { spacerRef, spacerStyle, style };
}

/** The layout viewport's height: what a full-screen layer fills, whatever the keyboard does. */
function layoutHeight(): number {
  return document.documentElement.clientHeight || window.innerHeight;
}

/**
 * How many pixels of the screen the on-screen keyboard covers, from window.visualViewport
 * (0 without a keyboard, or where the browser has no visual viewport). A field at the bottom
 * of a full-screen viewer moves up by this much and sits on the keyboard, while the photo,
 * reel or story behind it stays exactly where it is (it never resizes, so it keeps playing).
 */
export function useKeyboardInset(isActive = true): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!isActive || !viewport) return undefined;
    const update = () => {
      const covered = layoutHeight() - (viewport.height + viewport.offsetTop);
      setInset(covered >= KEYBOARD_MIN_PX ? Math.round(covered) : 0);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [isActive]);
  return isActive ? inset : 0;
}

/**
 * For a field over a full-screen viewer: a touch focuses it without the browser scrolling the
 * page (or the list behind it) to the field, so the media behind stays put while typing.
 */
export const FOCUS_WITHOUT_SCROLL = {
  onPointerDown: (event: PointerEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const field = event.currentTarget;
    if (event.pointerType === 'mouse' || document.activeElement === field || field.disabled) {
      return;
    }
    event.preventDefault();
    field.focus({ preventScroll: true });
  },
  onFocus: () => {
    if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
  },
};
