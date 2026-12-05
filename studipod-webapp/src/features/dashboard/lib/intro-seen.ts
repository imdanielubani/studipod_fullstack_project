/**
 * Whether this browser has already shown the new-candidate intro (welcome and tour), so it
 * only appears on the first visit. A UI flag only, so it lives in localStorage; nothing
 * personal is stored.
 */
const STORAGE_KEY = 'studipod.intro-seen';

export function hasSeenIntro(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    // Storage blocked (private mode, site data off): treat as seen rather than repeat it.
    return true;
  }
}

export function markIntroSeen(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Not remembered next time; this visit still closes it.
  }
}
