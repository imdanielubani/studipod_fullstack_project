import {
  bookingSettingsFromStored,
  changedBookingKeys,
  checkBookingSettings,
  lengthAllowed,
  pickBookingSettings,
  publicBookingSettings,
} from './booking-settings';
import { DEFAULT_BOOKING_SETTINGS, type BookingSettings } from './bookings.constants';

const withRules = (changes: Partial<BookingSettings>): BookingSettings => ({
  ...DEFAULT_BOOKING_SETTINGS,
  ...changes,
});

describe('checkBookingSettings', () => {
  it('accepts the defaults', () => {
    expect(checkBookingSettings(DEFAULT_BOOKING_SETTINGS)).toEqual([]);
  });

  it('keeps session lengths in range, unique and ascending', () => {
    expect(checkBookingSettings(withRules({ sessionLengths: [] }))).toEqual([
      { field: 'sessionLengths', issue: 'range' },
    ]);
    expect(
      checkBookingSettings(withRules({ sessionLengths: [30, 45, 60, 90, 120, 150, 180] })),
    ).toEqual([{ field: 'sessionLengths', issue: 'range' }]);
    expect(checkBookingSettings(withRules({ sessionLengths: [4, 30] }))).toEqual([
      { field: 'sessionLengths', issue: 'range' },
    ]);
    expect(checkBookingSettings(withRules({ sessionLengths: [30, 30] }))).toEqual([
      { field: 'sessionLengths', issue: 'unique' },
    ]);
    expect(checkBookingSettings(withRules({ sessionLengths: [60, 30] }))).toEqual([
      { field: 'sessionLengths', issue: 'order' },
    ]);
  });

  it('keeps the custom minimum below its maximum', () => {
    expect(
      checkBookingSettings(withRules({ customLength: { enabled: true, min: 60, max: 60 } })),
    ).toEqual([{ field: 'customLength', issue: 'order' }]);
    expect(
      checkBookingSettings(withRules({ customLength: { enabled: true, min: 4, max: 241 } })),
    ).toEqual([
      { field: 'customLength.min', issue: 'range' },
      { field: 'customLength.max', issue: 'range' },
    ]);
  });

  it('never lets Private sessions be switched off', () => {
    expect(
      checkBookingSettings(withRules({ visibility: { private: false, group: true, open: true } })),
    ).toEqual([{ field: 'visibility.private', issue: 'required' }]);
  });

  it('checks group sizes, timings and reliability ranges', () => {
    const problems = checkBookingSettings(
      withRules({
        maxPeople: { private: 1, group: 50, open: 101 },
        requestExpiryDays: 31,
        lateCancellationHours: 49,
        noShowAfterMinutes: 0,
        practiseNowExpirySeconds: 29,
        weeklyBookingLimit: 0,
        reliability: { windowDays: 6, flagAfterStrikes: 21, restrictionDays: 91 },
      }),
    );
    expect(problems).toEqual([
      { field: 'maxPeople.private', issue: 'range' },
      { field: 'maxPeople.open', issue: 'range' },
      { field: 'requestExpiryDays', issue: 'range' },
      { field: 'lateCancellationHours', issue: 'range' },
      { field: 'noShowAfterMinutes', issue: 'range' },
      { field: 'practiseNowExpirySeconds', issue: 'range' },
      { field: 'weeklyBookingLimit', issue: 'range' },
      { field: 'reliability.windowDays', issue: 'range' },
      { field: 'reliability.flagAfterStrikes', issue: 'range' },
      { field: 'reliability.restrictionDays', issue: 'range' },
    ]);
  });

  it('rejects fractions', () => {
    expect(checkBookingSettings(withRules({ requestExpiryDays: 2.5 }))).toEqual([
      { field: 'requestExpiryDays', issue: 'range' },
    ]);
  });
});

describe('stored booking settings', () => {
  it('fills missing rules from the defaults', () => {
    expect(bookingSettingsFromStored({ requestExpiryDays: 3 })).toEqual(
      withRules({ requestExpiryDays: 3 }),
    );
    expect(bookingSettingsFromStored({ reliability: { windowDays: 60 } }).reliability).toEqual({
      ...DEFAULT_BOOKING_SETTINGS.reliability,
      windowDays: 60,
    });
  });

  it('falls back to the defaults when the stored rules are broken', () => {
    expect(bookingSettingsFromStored(null)).toEqual(DEFAULT_BOOKING_SETTINGS);
    expect(bookingSettingsFromStored({ sessionLengths: [90, 30] })).toEqual(
      DEFAULT_BOOKING_SETTINGS,
    );
  });

  it('keeps only known keys and lists what changed', () => {
    const extra = { ...DEFAULT_BOOKING_SETTINGS, surprise: true } as BookingSettings;
    expect(pickBookingSettings(extra)).toEqual(DEFAULT_BOOKING_SETTINGS);
    expect(
      changedBookingKeys(
        DEFAULT_BOOKING_SETTINGS,
        withRules({ weeklyBookingLimit: 5, sessionLengths: [30, 60] }),
      ).sort(),
    ).toEqual(['sessionLengths', 'weeklyBookingLimit']);
  });

  it('hides the reliability and weekly limit from candidates', () => {
    const shown = publicBookingSettings(DEFAULT_BOOKING_SETTINGS);
    expect(shown).not.toHaveProperty('reliability');
    expect(shown).not.toHaveProperty('weeklyBookingLimit');
    expect(shown.sessionLengths).toEqual([30, 45, 60, 90]);
  });
});

describe('lengthAllowed', () => {
  it('allows a listed length or a custom one in range', () => {
    expect(lengthAllowed(DEFAULT_BOOKING_SETTINGS, 45)).toBe(true);
    expect(lengthAllowed(DEFAULT_BOOKING_SETTINGS, 75)).toBe(true);
    expect(lengthAllowed(DEFAULT_BOOKING_SETTINGS, 181)).toBe(false);
    expect(lengthAllowed(DEFAULT_BOOKING_SETTINGS, 4)).toBe(false);
  });

  it('allows only listed lengths when custom lengths are off', () => {
    const settings = withRules({ customLength: { enabled: false, min: 5, max: 180 } });
    expect(lengthAllowed(settings, 60)).toBe(true);
    expect(lengthAllowed(settings, 75)).toBe(false);
  });
});
