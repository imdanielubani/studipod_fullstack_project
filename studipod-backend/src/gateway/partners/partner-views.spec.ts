import { aboutOf } from './partner-views';

describe('aboutOf', () => {
  it('shows their About you text', () => {
    expect(
      aboutOf({
        profession: { professionId: null, educationLevelId: null, about: 'Happy to examine.' },
      }),
    ).toBe('Happy to examine.');
  });

  it('is null when they have not written one', () => {
    expect(aboutOf({})).toBeNull();
    expect(aboutOf({ profession: { professionId: null, educationLevelId: null } })).toBeNull();
    expect(
      aboutOf({ profession: { professionId: null, educationLevelId: null, about: '  ' } }),
    ).toBeNull();
  });
});
