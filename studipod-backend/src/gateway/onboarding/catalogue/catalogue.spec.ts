import { COUNTRY_CODES, EXAMS, REGION_CATALOGUES } from './catalogue.data';
import { CatalogueService, WHOLE_COUNTRY_REGION } from './catalogue.service';
import { COUNTRY_TIMEZONES } from './country-timezones';

function isValidZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

describe('onboarding catalogue', () => {
  const catalogue = new CatalogueService();

  it('lists 195 countries by English name, with a time zone for every one', () => {
    const countries = catalogue.listCountries();
    expect(countries).toHaveLength(195);
    expect(countries.find((country) => country.code === 'GB')).toEqual({
      code: 'GB',
      name: 'United Kingdom',
      shortName: 'UK',
    });
    expect(COUNTRY_CODES.filter((code) => !COUNTRY_TIMEZONES[code])).toEqual([]);
  });

  it('uses only real IANA time zones', () => {
    const zones = [
      ...Object.values(COUNTRY_TIMEZONES).flatMap((value) =>
        typeof value === 'string' ? [value] : value.map(([id]) => id),
      ),
      ...Object.values(REGION_CATALOGUES).flatMap((item) =>
        item.regions.flatMap((region) => region.timezones.map((zone) => zone.id)),
      ),
    ];
    expect(zones.filter((zone) => !isValidZone(zone))).toEqual([]);
  });

  it('serves detailed regions, or the whole country (with a choice of zones when it has several)', () => {
    expect(catalogue.regionsOf('US')?.kind).toBe('state');
    expect(catalogue.regionsOf('FR')).toEqual({
      kind: 'region',
      regions: [
        {
          id: WHOLE_COUNTRY_REGION,
          name: 'France',
          timezones: [{ id: 'Europe/Paris', name: 'France' }],
        },
      ],
    });
    expect(catalogue.regionsOf('BR')?.regions[0]?.timezones.length).toBeGreaterThan(1);
    expect(catalogue.regionsOf('XX')).toBeNull();
  });

  it('searches professions and lists exams for the chosen countries', () => {
    expect(catalogue.searchProfessions('').length).toBeGreaterThan(0);
    expect(catalogue.searchProfessions('DOCTOR').map((item) => item.id)).toContain(
      'medical-doctor',
    );
    expect(catalogue.listExams(['GB']).every((exam) => exam.country === 'GB')).toBe(true);
    expect(new Set(EXAMS.map((exam) => exam.id)).size).toBe(EXAMS.length);
  });
});
