/**
 * Back to the top of the Feed. Tablet and desktop scroll inside the shell's main area;
 * phones scroll the window. Smooth unless reduced motion is on.
 */
export function scrollFeedToTop(): void {
  const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior: ScrollBehavior = isReduced ? 'auto' : 'smooth';
  document.getElementById('main')?.scrollTo({ top: 0, behavior });
  window.scrollTo({ top: 0, behavior });
}
