import { toE164 } from './phone-number';

describe('toE164', () => {
  it.each([
    ['+44 7700 900123', null, '+447700900123'],
    ['+44 (0)7700 900123', null, '+447700900123'],
    ['+44 07700 900123', null, '+447700900123'],
    ['0044 7700 900123', null, '+447700900123'],
    ['+234 803 123 4214', null, '+2348031234214'],
    ['+1 (415) 555-0132', null, '+14155550132'],
    ['+39 06 1234 5678', null, '+390612345678'],
  ])('reads %s with its country code', (input, country, expected) => {
    expect(toE164(input, country)).toBe(expected);
  });

  it.each([
    ['07700 900123', 'GB', '+447700900123'],
    ['0803 123 4214', 'NG', '+2348031234214'],
    ['(415) 555-0132', 'US', '+14155550132'],
    ['1 415 555 0132', 'us', '+14155550132'],
    ['024 123 4567', 'GH', '+233241234567'],
  ])('uses the home country for %s', (input, country, expected) => {
    expect(toE164(input, country)).toBe(expected);
  });

  it('needs a country code when there is no home country', () => {
    expect(toE164('07700 900123', null)).toBeNull();
    expect(toE164('07700 900123', 'ZZ')).toBeNull();
  });

  it.each([
    [''],
    ['   '],
    ['call me'],
    ['+44 7700 9001+23'],
    ['44+7700900123'],
    ['+999 1234 5678'],
    ['+44 123'],
    ['+1 555 0132'],
    ['+44 0000 000000'],
    ['+44 7700 900123 456789012'],
    ['+44 7700 900123; DROP TABLE'],
  ])('refuses %s', (input) => {
    expect(toE164(input, 'GB')).toBeNull();
  });

  it('never returns more than 15 digits', () => {
    const result = toE164('+880 1234 5678 9012', null);
    expect(result === null || result.length <= 16).toBe(true);
  });
});
