import { DEFAULT_MATCHING_SETTINGS, type MatchingSettings } from './matching.constants';
import {
  allowanceWindow,
  changedSettingKeys,
  checkMatchingSettings,
  pickSettings,
  settingsFromStored,
  weightsFromStored,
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

describe('weightsFromStored (profession is no longer a factor)', () => {
  it('has exam based defaults adding up to 100, with no profession', () => {
    expect(DEFAULT_MATCHING_SETTINGS.weights).toEqual({
      exam: 25,
      availability: 25,
      subjects: 20,
      weakAreas: 20,
      timezone: 10,
    });
    expect(DEFAULT_MATCHING_SETTINGS.weights).not.toHaveProperty('profession');
  });

  it('turns weights saved at the old defaults into the new defaults', () => {
    const old = {
      exam: 25,
      availability: 25,
      subjects: 15,
      weakAreas: 15,
      profession: 10,
      timezone: 10,
    };
    expect(weightsFromStored(old)).toEqual(DEFAULT_MATCHING_SETTINGS.weights);
    expect(settingsFromStored({ weights: old, minimumScore: 35 })).toMatchObject({
      weights: DEFAULT_MATCHING_SETTINGS.weights,
      minimumScore: 35,
    });
  });

  it('drops a custom profession weight and scales the rest back up to 100', () => {
    const custom = {
      exam: 40,
      availability: 20,
      subjects: 10,
      weakAreas: 10,
      profession: 20,
      timezone: 0,
    };
    // 80 left: × 1.25 each.
    expect(weightsFromStored(custom)).toEqual({
      exam: 50,
      availability: 25,
      subjects: 13,
      weakAreas: 12,
      timezone: 0,
    });
    const settings = settingsFromStored({ weights: custom });
    expect(settings.weights).not.toHaveProperty('profession');
    expect(Object.values(settings.weights).reduce((sum, value) => sum + value, 0)).toBe(100);
    expect(checkMatchingSettings(settings)).toEqual([]);
  });

  it('keeps whole numbers adding up to exactly 100 when the scale is uneven', () => {
    const uneven = {
      exam: 30,
      availability: 30,
      subjects: 10,
      weakAreas: 10,
      profession: 13,
      timezone: 7,
    };
    const weights = weightsFromStored(uneven);
    expect(Object.values(weights).every(Number.isInteger)).toBe(true);
    expect(Object.values(weights).reduce((sum, value) => sum + value, 0)).toBe(100);
    expect(weights).toEqual({
      exam: 34,
      availability: 34,
      subjects: 12,
      weakAreas: 12,
      timezone: 8,
    });
  });

  it('uses the defaults when every weight was on profession or a weight is unreadable', () => {
    const allProfession = {
      exam: 0,
      availability: 0,
      subjects: 0,
      weakAreas: 0,
      profession: 100,
      timezone: 0,
    };
    expect(weightsFromStored(allProfession)).toEqual(DEFAULT_MATCHING_SETTINGS.weights);
    expect(weightsFromStored({ exam: 'lots', profession: 10 })).toEqual(
      DEFAULT_MATCHING_SETTINGS.weights,
    );
    expect(weightsFromStored(null)).toEqual(DEFAULT_MATCHING_SETTINGS.weights);
  });

  it('never stores or returns a profession weight', () => {
    const withProfession = {
      ...valid,
      weights: { ...valid.weights, profession: 0 },
    } as unknown as MatchingSettings;
    expect(pickSettings(withProfession).weights).not.toHaveProperty('profession');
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
