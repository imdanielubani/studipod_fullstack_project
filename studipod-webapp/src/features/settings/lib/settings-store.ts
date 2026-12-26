import { create } from 'zustand';

import type { ClockFormat } from '@/lib/utilities/clock';
import type { DateFormat, WeekStart } from '@/lib/utilities/date-preferences';

import { readCookieChoices, writeCookieChoices } from './cookie-choices';
import {
  applyLanguage,
  DEFAULT_LANGUAGE,
  isSameLanguage,
  readCachedLanguage,
  writeCachedLanguage,
  type LanguageChoices,
} from './language-preferences';

/**
 * The name and email the menu's profile card shows. Personal information itself reads and
 * saves the account (`useAccount`), and copies a saved name here.
 */
export type Personal = {
  firstName: string;
  lastName: string;
  email: string;
};

export type Visibility = 'same-exam' | 'everyone' | 'invite-only';
export type MessagePolicy = 'partners-groups' | 'partners' | 'everyone';

export type Privacy = {
  visibility: Visibility;
  showProfession: boolean;
  showEducation: boolean;
  showExam: boolean;
  showAvailability: boolean;
  /** Hiding your own online status also hides everyone else's from you. */
  showOnline: boolean;
  whoCanMessage: MessagePolicy;
  readReceipts: boolean;
  useActivity: boolean;
};

export type { DateFormat, WeekStart };
export type TimeFormat = ClockFormat;

export type SettingsState = {
  personal: Personal;
  /** Saved to the account (`useLanguagePreferences`); applied to every date and time shown. */
  language: LanguageChoices;
  privacy: Privacy;
  /** Shared by Privacy & visibility and Cookie settings. Off until the candidate opts in. */
  cookies: { analytics: boolean; preferences: boolean };
};

export const INITIAL_SETTINGS: SettingsState = {
  // Empty until the signed-in candidate's name and email arrive (seedFromSession).
  personal: { firstName: '', lastName: '', email: '' },
  language: DEFAULT_LANGUAGE,
  privacy: {
    visibility: 'same-exam',
    showProfession: true,
    showEducation: true,
    showExam: true,
    showAvailability: true,
    showOnline: true,
    whoCanMessage: 'everyone',
    // On by default, as the API has it.
    readReceipts: true,
    useActivity: true,
  },
  cookies: { analytics: false, preferences: true },
};

type Slice = keyof SettingsState;

type SettingsStore = SettingsState & {
  /** Replaces part of one slice; every update makes new objects (nothing is mutated). */
  update: <K extends Slice>(
    key: K,
    patch: SettingsState[K] extends readonly unknown[]
      ? SettingsState[K]
      : Partial<SettingsState[K]>,
  ) => void;
  /**
   * Takes the signed-in candidate's name and email, once per visit, so Settings shows the
   * same person as the rest of the app. Later edits here are kept.
   */
  seedFromSession: (candidate: { firstName: string; lastName: string; email: string }) => void;
  hasSeeded: boolean;
  /**
   * A cookie choice exists (this browser's, or the account's once loaded): the cookie banner
   * is not shown. Changing `cookies` sets it.
   */
  hasCookieChoice: boolean;
  /** This browser's cookie choices have been read (after hydration). */
  hasReadCookieChoices: boolean;
  /** Takes the cookie choices saved in this browser (after hydration, so nothing flickers). */
  loadCookieChoices: () => void;
  /**
   * Takes this browser's copy of the account's Language & region choices (after hydration, so
   * the server's page and the first paint match), until the account's own arrive.
   */
  loadCachedLanguage: () => void;
  reset: () => void;
};

/**
 * The candidate's settings shared across Settings pages for this visit: a change on one page
 * shows on the others. Cookie choices are also kept in this browser; Privacy & visibility
 * reads and saves its choices on the account (`useProfileVisibility`, `useMessagingSettings`),
 * and so does Language & region (`useLanguagePreferences`; this slice mirrors the account's).
 */
export const useSettingsStore = create<SettingsStore>((set) => ({
  ...INITIAL_SETTINGS,
  hasSeeded: false,
  hasCookieChoice: false,
  hasReadCookieChoices: false,
  seedFromSession: (candidate) =>
    set((state) =>
      state.hasSeeded
        ? state
        : {
            hasSeeded: true,
            personal: {
              ...state.personal,
              firstName: candidate.firstName || state.personal.firstName,
              lastName: candidate.lastName || state.personal.lastName,
              email: candidate.email || state.personal.email,
            },
          },
    ),
  loadCookieChoices: () => {
    const saved = readCookieChoices();
    set(
      saved
        ? { cookies: saved, hasCookieChoice: true, hasReadCookieChoices: true }
        : { hasReadCookieChoices: true },
    );
  },
  loadCachedLanguage: () => {
    const saved = readCachedLanguage();
    if (!saved) return;
    applyLanguage(saved);
    set((state) => (isSameLanguage(state.language, saved) ? state : { language: saved }));
  },
  update: (key, patch) =>
    set((state) => {
      const next = Array.isArray(patch)
        ? patch
        : { ...(state[key] as object), ...(patch as object) };
      // Cookie choices outlive the visit: they're kept in this browser.
      if (key === 'cookies') {
        writeCookieChoices(next as SettingsState['cookies']);
        // Preference cookies cover this browser's copy of Language & region: kept while
        // allowed, forgotten when not (the account keeps the choices either way).
        writeCachedLanguage(state.language);
      }
      if (key === 'language') {
        const language = next as LanguageChoices;
        // Set before anything redraws, so every date and time shown uses the new choice.
        applyLanguage(language);
        writeCachedLanguage(language);
      }
      if (key === 'cookies') {
        return { cookies: next as SettingsState['cookies'], hasCookieChoice: true };
      }
      return { [key]: next };
    }),
  reset: () => {
    applyLanguage(INITIAL_SETTINGS.language);
    set({
      ...INITIAL_SETTINGS,
      hasSeeded: false,
      hasCookieChoice: false,
      hasReadCookieChoices: false,
    });
  },
}));
