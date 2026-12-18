import { useEffect, useState, type CSSProperties } from 'react';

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
