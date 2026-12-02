import { useSyncExternalStore } from 'react';

/**
 * Whether the candidate chose the full sidebar or the 72px rail on laptops and desktops.
 * `null` means no choice yet: the width decides (full from 1280px, rail below).
 * A layout preference only, so it lives in localStorage; nothing personal is stored.
 */
export type SidebarPreference = 'expanded' | 'collapsed' | null;

const STORAGE_KEY = 'studipod.sidebar';
const listeners = new Set<() => void>();

function read(): SidebarPreference {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'expanded' || value === 'collapsed' ? value : null;
  } catch {
    // Storage can be blocked (private mode, site data off): fall back to the default.
    return null;
  }
}

let current: SidebarPreference | undefined;

function getSnapshot(): SidebarPreference {
  if (current === undefined) current = read();
  return current;
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  // A choice made in another tab applies here too.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    current = undefined;
    onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** Remember the choice and update every sidebar on the page. */
export function setSidebarPreference(value: Exclude<SidebarPreference, null>): void {
  current = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Not remembered next time, but this visit still follows the choice.
  }
  listeners.forEach((listener) => listener());
}

/** The remembered choice; the server renders with no choice and the client corrects it. */
export function useSidebarPreference(): SidebarPreference {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** Test helper: forget the cached value so the next read comes from storage. */
export function resetSidebarPreferenceCache(): void {
  current = undefined;
}
