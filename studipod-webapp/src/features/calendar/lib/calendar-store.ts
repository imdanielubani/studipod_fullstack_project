import { create } from 'zustand';

import type { CalendarPreview } from './sample-calendar';

/**
 * Google Calendar sync and the second timezone, held in memory for this visit. UI only:
 * nothing is sent to Google, and a reload starts with sync off again.
 */
export type SyncStatus = 'off' | 'connected' | 'stopped';

export type SyncSettings = {
  /** Confirmed sessions are added to Google with the join link. */
  addSessions: boolean;
  /** Exam days are added as all-day events. */
  addExamDays: boolean;
  /** Google busy times block availability. Off unless switched on. */
  blockBusy: boolean;
};

type CalendarState = {
  sync: SyncStatus;
  settings: SyncSettings;
  showSecondTimezone: boolean;
};

type CalendarActions = {
  connect: (settings: SyncSettings) => void;
  disconnect: () => void;
  setSetting: (key: keyof SyncSettings, value: boolean) => void;
  setShowSecondTimezone: (value: boolean) => void;
  /** Starts the page in one of the design's sync states. */
  applyPreview: (preview: CalendarPreview) => void;
  reset: () => void;
};

export const DEFAULT_SYNC_SETTINGS: SyncSettings = {
  addSessions: true,
  addExamDays: true,
  blockBusy: false,
};

const INITIAL: CalendarState = {
  sync: 'off',
  settings: DEFAULT_SYNC_SETTINGS,
  showSecondTimezone: false,
};

export const useCalendarStore = create<CalendarState & CalendarActions>((set) => ({
  ...INITIAL,
  connect: (settings) => set({ sync: 'connected', settings }),
  disconnect: () => set({ sync: 'off', settings: DEFAULT_SYNC_SETTINGS }),
  setSetting: (key, value) => set((state) => ({ settings: { ...state.settings, [key]: value } })),
  setShowSecondTimezone: (value) => set({ showSecondTimezone: value }),
  applyPreview: (preview) => {
    if (preview === 'connected') {
      set({ sync: 'connected', settings: { ...DEFAULT_SYNC_SETTINGS, blockBusy: true } });
    }
    if (preview === 'sync-stopped') {
      set({ sync: 'stopped', settings: { ...DEFAULT_SYNC_SETTINGS, blockBusy: true } });
    }
  },
  reset: () => set(INITIAL),
}));
