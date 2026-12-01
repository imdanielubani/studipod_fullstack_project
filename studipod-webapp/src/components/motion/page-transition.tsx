import { ViewTransition, type ReactNode } from 'react';

/** Transition types passed to `router.push` / `<Link transitionTypes>` for directional moves. */
export const NAV_FORWARD = 'nav-forward';
export const NAV_BACK = 'nav-back';

/**
 * Animates a page in and out on navigation: a quick fade out, then a fade and 8px rise in.
 * Navigations tagged `nav-forward` / `nav-back` slide instead (onboarding steps). Wrap the
 * content of each page (not a layout: layouts persist, so they never enter or exit).
 * Browsers without view transitions simply swap the page.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ [NAV_FORWARD]: NAV_FORWARD, [NAV_BACK]: NAV_BACK, default: 'page-fade' }}
      exit={{ [NAV_FORWARD]: NAV_FORWARD, [NAV_BACK]: NAV_BACK, default: 'page-fade' }}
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
