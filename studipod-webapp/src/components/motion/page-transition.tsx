import { ViewTransition, type ReactNode } from 'react';

/** Transition types passed to `router.push` / `<Link transitionTypes>` for directional moves. */
export const NAV_FORWARD = 'nav-forward';
export const NAV_BACK = 'nav-back';

/**
 * Ordinary page changes swap the page at once: no snapshot of the old page, so phones never
 * pause on a page change (the new page's own content rises in quickly). Navigations tagged
 * `nav-forward` / `nav-back` slide 16px (onboarding steps). Wrap the content of each page
 * (not a layout: layouts persist, so they never enter or exit).
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ [NAV_FORWARD]: NAV_FORWARD, [NAV_BACK]: NAV_BACK, default: 'none' }}
      exit={{ [NAV_FORWARD]: NAV_FORWARD, [NAV_BACK]: NAV_BACK, default: 'none' }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

/**
 * Keeps an element still (no fade, no slide) while the page around it changes, for example
 * the brand panel beside the authentication forms. `name` must be unique on the page.
 */
export function TransitionAnchor({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewTransition name={name} share="anchor" default="none">
      {children}
    </ViewTransition>
  );
}
