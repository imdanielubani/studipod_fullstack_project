import { create } from 'zustand';

import type { CalendarPreview } from './sample-calendar';

/**
 * Calendar page settings held in memory for this visit: the built-in sample's second timezone
 * switch (with the API the second timezone is saved to the account, see
 * `use-calendar-timezones.ts`), and the sync state a design preview (`?preview=connected` or `sync-stopped`) starts
 * the page in. Real Google Calendar sync is read from the API (see `use-google-sync.ts`).
 */
export type SyncStatus = 'off' | 'connected' | 'stopped';

type CalendarState = {
  /** The sync state a design preview asked for; null follows the real connection. */
  previewSync: SyncStatus | null;
  showSecondTimezone: boolean;
};

type CalendarActions = {
  setShowSecondTimezone: (value: boolean) => void;
  /** Starts the page in one of the design's sync states. */
  applyPreview: (preview: CalendarPreview) => void;
  /** Connecting or disconnecting for real leaves the design preview. */
  clearPreviewSync: () => void;
  reset: () => void;
};

const INITIAL: CalendarState = {
  previewSync: null,
  showSecondTimezone: false,
};

export const useCalendarStore = create<CalendarState & CalendarActions>((set) => ({
  ...INITIAL,
  setShowSecondTimezone: (value) => set({ showSecondTimezone: value }),
  applyPreview: (preview) => {
    if (preview === 'connected') set({ previewSync: 'connected' });
    if (preview === 'sync-stopped') set({ previewSync: 'stopped' });
  },
  clearPreviewSync: () => set({ previewSync: null }),
  reset: () => set(INITIAL),
}));
