/**
 * Which banners the candidate put away with Not now (or the close button) during this visit,
 * per candidate, in `sessionStorage` (`studipod.prompts.dismissed.<candidate id>`). A reload
 * keeps it; opening the app again (a new tab, window or launch) starts afresh, so a banner
 * comes back on the next open, with no waiting period and no limit. Nothing personal is
 * stored. The day-based memory older versions kept in `localStorage` is removed on read.
 */

export type PromptKind = 'push' | 'install';

/** Whether each banner was put away during this visit. */
export type Dismissed = Readonly<Record<PromptKind, boolean>>;

export const NOTHING_DISMISSED: Dismissed = { push: false, install: false };

const KEY_PREFIX = 'studipod.prompts.dismissed.';
/** Where older versions kept Not now counts and times (14 and 30 days). */
const LEGACY_KEY_PREFIX = 'studipod.prompts.';

export function dismissedKey(candidateId: string): string {
  return `${KEY_PREFIX}${candidateId}`;
}

export function legacyMemoryKey(candidateId: string): string {
  return `${LEGACY_KEY_PREFIX}${candidateId}`;
}

/** Reads what was stored, checking every field (storage can be edited). */
export function parseDismissed(raw: string | null): Dismissed {
  if (!raw) return NOTHING_DISMISSED;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return NOTHING_DISMISSED;
  }
  if (typeof value !== 'object' || value === null) return NOTHING_DISMISSED;
  const data = value as Record<string, unknown>;
  return { push: data.push === true, install: data.install === true };
}

function storage(kind: 'sessionStorage' | 'localStorage'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window[kind];
  } catch {
    return null;
  }
}

/** This candidate's choices in this visit (none on a new open). */
export function loadDismissed(candidateId: string): Dismissed {
  try {
    storage('localStorage')?.removeItem(legacyMemoryKey(candidateId));
  } catch {
    // Storage blocked: nothing old to remove.
  }
  try {
    return parseDismissed(storage('sessionStorage')?.getItem(dismissedKey(candidateId)) ?? null);
  } catch {
    return NOTHING_DISMISSED;
  }
}

export function saveDismissed(candidateId: string, dismissed: Dismissed): void {
  try {
    storage('sessionStorage')?.setItem(dismissedKey(candidateId), JSON.stringify(dismissed));
  } catch {
    // Private mode or a full disk: the choice then lasts until this page is reloaded.
  }
}

/** Not now or close: put away until the next open. `false` brings it back in this visit. */
export function withDismissed(dismissed: Dismissed, kind: PromptKind, value = true): Dismissed {
  return dismissed[kind] === value ? dismissed : { ...dismissed, [kind]: value };
}
