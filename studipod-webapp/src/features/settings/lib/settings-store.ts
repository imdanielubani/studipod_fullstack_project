import { create } from 'zustand';

import { setClockFormat, type ClockFormat } from '@/lib/utilities/clock';
import { readClockFormat, writeClockFormat } from '@/lib/utilities/clock-preference';

import { readCookieChoices, writeCookieChoices } from './cookie-choices';

import type { PartnerLevel } from './sample-settings';

/**
 * The name and email the menu's profile card shows. Personal information itself reads and
 * saves the account (`useAccount`), and copies a saved name here.
 */
export type Personal = {
  firstName: string;
  lastName: string;
  email: string;
};

export type Profile = {
  /** A local preview (object URL) only: nothing is uploaded. */
  photoUrl: string | null;
  categoryId: string;
  professionId: string | null;
  educationId: string;
  about: string;
  sessionLength: number;
  isCustomLength: boolean;
  studyLanguage: string;
  partnerLevel: PartnerLevel;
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

export type DateFormat = 'weekday' | 'numeric' | 'iso';
export type TimeFormat = ClockFormat;
export type WeekStart = 'monday' | 'sunday' | 'saturday';

export type SettingsState = {
  personal: Personal;
  profile: Profile;
  location: { countryCode: string; regionId: string };
  language: { app: 'en-GB'; dateFormat: DateFormat; timeFormat: TimeFormat; weekStart: WeekStart };
  privacy: Privacy;
  /** Shared by Privacy & visibility and Cookie settings. Off until the candidate opts in. */
  cookies: { analytics: boolean; preferences: boolean };
  /** Two-step verification is sample only; the password and devices come from the account. */
  security: { isTwoStepOn: boolean };
};

export const INITIAL_SETTINGS: SettingsState = {
  personal: {
    firstName: 'Daniel',
    lastName: 'Ubani',
    email: 'daniel.ubani@nhs.net',
  },
  profile: {
    photoUrl: null,
    categoryId: 'medical',
    professionId: 'medical-doctor',
    educationId: 'postgraduate',
    about:
      'Medical doctor in London. Happy to be the examiner. I like running pharmacology and physiology mock questions.',
    sessionLength: 60,
    isCustomLength: false,
    studyLanguage: 'en',
    partnerLevel: 'similar',
  },
  location: { countryCode: 'GB', regionId: 'london' },
  language: { app: 'en-GB', dateFormat: 'weekday', timeFormat: '12h', weekStart: 'monday' },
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
  security: { isTwoStepOn: false },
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
  /** Takes the cookie choices saved in this browser (after hydration, so nothing flickers). */
  loadCookieChoices: () => void;
  /**
   * Takes the 12- or 24-hour choice saved in this browser (after hydration, so the server's
   * page and the first paint match); ignored while preference cookies are off.
   */
  loadTimeFormat: () => void;
  reset: () => void;
};

/**
 * The candidate's settings for this visit (sample data, kept in memory only): a change on
 * one page shows on the others, and a reload starts from the sample again. Exceptions:
 * cookie choices are kept in this browser, and with an API Privacy & visibility reads and
 * saves its choices there (`useProfileVisibility`, `useMessagingSettings`).
 */
export const useSettingsStore = create<SettingsStore>((set) => ({
  ...INITIAL_SETTINGS,
  hasSeeded: false,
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
    if (saved) set({ cookies: saved });
  },
  loadTimeFormat: () => {
    if (readCookieChoices()?.preferences === false) return;
    const saved = readClockFormat();
    if (!saved) return;
    setClockFormat(saved);
    set((state) =>
      state.language.timeFormat === saved
        ? state
        : { language: { ...state.language, timeFormat: saved } },
    );
  },
  update: (key, patch) =>
    set((state) => {
      const next = Array.isArray(patch)
        ? patch
        : { ...(state[key] as object), ...(patch as object) };
      // Cookie choices outlive the visit: they're kept in this browser.
      if (key === 'cookies') {
        const cookies = next as SettingsState['cookies'];
        writeCookieChoices(cookies);
        // Preference cookies cover the time format: kept while allowed, forgotten when not.
        writeClockFormat(cookies.preferences ? state.language.timeFormat : null);
      }
      if (key === 'language') {
        const { timeFormat } = next as SettingsState['language'];
        // Set before anything redraws, so every time shown uses the new format.
        setClockFormat(timeFormat);
        const cookies = readCookieChoices() ?? state.cookies;
        writeClockFormat(cookies.preferences ? timeFormat : null);
      }
      return { [key]: next };
    }),
  reset: () => {
    setClockFormat(INITIAL_SETTINGS.language.timeFormat);
    set({ ...INITIAL_SETTINGS, hasSeeded: false });
  },
}));

/** Profile completeness: everything but the photo is filled in the sample (90%). */
export function profileCompletion(profile: Profile): number {
  return profile.photoUrl ? 100 : 90;
}
