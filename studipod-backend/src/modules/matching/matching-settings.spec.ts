import { DEFAULT_MATCHING_SETTINGS, type MatchingSettings } from './matching.constants';
import {
  allowanceWindow,
  changedSettingKeys,
  checkMatchingSettings,
  settingsFromStored,
} from './matching-settings';

const valid = DEFAULT_MATCHING_SETTINGS;
const withChanges = (changes: Partial<MatchingSettings>): MatchingSettings => ({
  ...valid,
  ...changes,
});

describe('checkMatchingSettings', () => {
  it('accepts the defaults', () => {
    expect(checkMatchingSettings(valid)).toEqual([]);
  });

  it('needs weights adding up to 100, each within 0 to 100', () => {
    expect(checkMatchingSettings(withChanges({ weights: { ...valid.weights, exam: 30 } }))).toEqual(
      [{ field: 'weights', issue: 'sum' }],
    );
    expect(checkMatchingSettings(withChanges({ weights: { ...valid.weights, exam: -5 } }))).toEqual(
      [{ field: 'weights.exam', issue: 'range' }],
    );
  });

  it('needs ratings in order and the minimum below Good', () => {
    expect(
      checkMatchingSettings(withChanges({ ratings: { excellent: 70, veryGood: 75, good: 60 } })),
    ).toEqual([{ field: 'ratings', issue: 'order' }]);
    expect(checkMatchingSettings(withChanges({ minimumScore: 60 }))).toEqual([
      { field: 'minimumScore', issue: 'below_good' },
    ]);
  });

  it('checks ranges, sort options, the timezone and the reset day', () => {
    const problems = checkMatchingSettings(
      withChanges({
        pageSize: 3,
        noteMaxLength: 2000,
        weeklyRequestLimit: 1.5,
        sortOptions: ['online', 'online'],
        limitResetDay: 'someday' as MatchingSettings['limitResetDay'],
      }),
    );
    expect(problems).toEqual([
      { field: 'pageSize', issue: 'range' },
      { field: 'noteMaxLength', issue: 'range' },
      { field: 'weeklyRequestLimit', issue: 'range' },
      { field: 'sortOptions', issue: 'unique' },
      { field: 'limitResetDay', issue: 'invalid' },
    ]);
    expect(checkMatchingSettings(withChanges({ sortOptions: ['online'] }))).toEqual([
      { field: 'sortOptions', issue: 'must_include_best' },
    ]);
  });
});

describe('settingsFromStored', () => {
  it('fills missing keys from the defaults and ignores unknown ones', () => {
    const stored = { weeklyRequestLimit: 8, ratings: { good: 55 }, extra: true };
    const settings = settingsFromStored(stored);
    expect(settings.weeklyRequestLimit).toBe(8);
    expect(settings.ratings).toEqual({ excellent: 85, veryGood: 75, good: 55 });
    expect(settings).not.toHaveProperty('extra');
  });

  it('drops the removed Discover defaults from older stored rules, valid or not', () => {
    const old = { minimumScore: 35, discoverDefaults: { matchSchedule: true, timezone: 'near' } };
    expect(settingsFromStored(old)).not.toHaveProperty('discoverDefaults');
    expect(settingsFromStored(old).minimumScore).toBe(35);
    const broken = { discoverDefaults: { timezone: 'somewhere' } };
    expect(settingsFromStored(broken)).not.toHaveProperty('discoverDefaults');
    expect(settingsFromStored(broken)).toEqual(DEFAULT_MATCHING_SETTINGS);
    expect(DEFAULT_MATCHING_SETTINGS).not.toHaveProperty('discoverDefaults');
  });

  it('falls back to the defaults when the stored rules break a rule', () => {
    expect(settingsFromStored({ weights: { exam: 90 } })).toBe(DEFAULT_MATCHING_SETTINGS);
    expect(settingsFromStored('nonsense')).toBe(DEFAULT_MATCHING_SETTINGS);
  });
});

describe('helpers', () => {
  it('names the changed keys', () => {
    expect(changedSettingKeys(valid, withChanges({ pageSize: 12, sortOptions: ['best'] }))).toEqual(
      ['sortOptions', 'pageSize'],
    );
  });

  it('starts the allowance week at 00:00 UTC on the reset day', () => {
    // Saturday 12 December 2026.
    const now = new Date('2026-12-12T15:30:00Z');
    expect(allowanceWindow('monday', now)).toEqual({
      start: new Date('2026-12-07T00:00:00Z'),
      resetsAt: new Date('2026-12-14T00:00:00Z'),
    });
    expect(allowanceWindow('saturday', now).start).toEqual(new Date('2026-12-12T00:00:00Z'));
  });
});
