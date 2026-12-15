import { CatalogueSnapshot } from '../../catalogue/catalogue-snapshot';
import { profileExtrasOf } from './admin-user-about';

const catalogue = new CatalogueSnapshot({
  exams: [],
  professions: [],
  groups: [],
  levels: [],
  languages: [],
  regions: [
    {
      id: 'r-london',
      slug: 'london',
      countryCode: 'GB',
      name: 'London',
      timezones: [{ id: 'Europe/London', name: 'UK time' }],
      live: true,
      sortOrder: 0,
    },
  ],
  countries: [],
});

describe('profileExtrasOf', () => {
  it('reads region, About you, session length and partner level', () => {
    expect(
      profileExtrasOf(
        {
          location: { homeCountry: 'GB', regionId: 'london' },
          profession: { about: 'Happy to be the examiner.' },
          'study-style': { sessionMinutes: 75, partnerLevel: 'any' },
        },
        catalogue,
      ),
    ).toEqual({
      region: 'London',
      aboutYou: 'Happy to be the examiner.',
      sessionMinutes: 75,
      partnerLevel: 'any',
    });
  });

  it('reads anything missing or malformed as not given', () => {
    const empty = { region: null, aboutYou: null, sessionMinutes: null, partnerLevel: null };
    expect(profileExtrasOf({}, catalogue)).toEqual(empty);
    expect(
      profileExtrasOf(
        {
          location: { homeCountry: 'GB', regionId: 'nowhere' },
          profession: { about: '  ' },
          'study-style': { sessionMinutes: '60', partnerLevel: 'expert' },
        },
        catalogue,
      ),
    ).toEqual(empty);
  });
});
