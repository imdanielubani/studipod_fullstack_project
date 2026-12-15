import { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { cleanAbout, isValidAbout, looksLikeHtml } from './onboarding-about';
import { checkProfession } from './onboarding-answers';
import { ONBOARDING_RULES } from './onboarding.constants';
import type { OnboardingAnswers } from './onboarding.types';

const catalogue = new CatalogueSnapshot({
  exams: [],
  professions: [
    {
      id: 'medical-doctor',
      name: 'Medical doctor',
      groupId: 'health',
      popular: true,
      live: true,
      sortOrder: 0,
    },
  ],
  groups: [],
  levels: [
    {
      id: 'postgraduate',
      name: 'Postgraduate degree',
      shortName: 'Postgraduate degree',
      hint: null,
      live: true,
      sortOrder: 0,
    },
  ],
  languages: [],
  regions: [],
  countries: [],
});

const STEP = { professionId: 'medical-doctor', educationLevelId: 'postgraduate' };

const issueOf = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error: unknown) {
    return (error as { details: unknown }).details;
  }
  return null;
};

describe('cleanAbout', () => {
  it('trims, keeps line breaks and allows at most one blank line', () => {
    expect(cleanAbout('  Hello\r\n\r\n\r\n\r\nthere \n  ')).toBe('Hello\n\nthere');
  });

  it('removes control and zero-width characters and turns tabs into spaces', () => {
    expect(cleanAbout('a\u0000b​c\td ')).toBe('abc d');
  });
});

describe('looksLikeHtml / isValidAbout', () => {
  it.each([
    '<b>hi</b>',
    'x </p>',
    '<!-- c -->',
    '<img src=x onerror=alert(1)>',
    'a &amp; b',
    '&#60;',
  ])('refuses %s', (text) => {
    expect(looksLikeHtml(text)).toBe(true);
    expect(isValidAbout(text)).toBe(false);
  });

  it.each(['I <3 physiology', 'a < b > c', 'Q&A sessions', '5 > 3'])('accepts %s', (text) => {
    expect(looksLikeHtml(text)).toBe(false);
    expect(isValidAbout(text)).toBe(true);
  });

  it('counts the cleaned text against the limit', () => {
    const max = ONBOARDING_RULES.maxAboutLength;
    expect(isValidAbout(`  ${'a'.repeat(max)}  `)).toBe(true);
    expect(isValidAbout('a'.repeat(max + 1))).toBe(false);
  });
});

describe('checkProfession with About you', () => {
  it('stores the cleaned text', () => {
    expect(
      checkProfession({ ...STEP, about: '  Happy to be the examiner. ' }, catalogue, {}),
    ).toEqual({ ...STEP, about: 'Happy to be the examiner.' });
  });

  it('keeps the saved text when the onboarding step leaves it out', () => {
    const saved: OnboardingAnswers = { profession: { ...STEP, about: 'Saved text' } };
    expect(checkProfession({ ...STEP, educationLevelId: null }, catalogue, saved)).toEqual({
      professionId: 'medical-doctor',
      educationLevelId: null,
      about: 'Saved text',
    });
  });

  it('clears it with null or an empty text', () => {
    const saved: OnboardingAnswers = { profession: { ...STEP, about: 'Saved text' } };
    expect(checkProfession({ ...STEP, about: null }, catalogue, saved)).toEqual(STEP);
    expect(checkProfession({ ...STEP, about: '   \n ' }, catalogue, saved)).toEqual(STEP);
  });

  it('refuses HTML and text over the limit, whatever the client sends', () => {
    expect(
      issueOf(() => checkProfession({ ...STEP, about: '<script>x</script>' }, catalogue, {})),
    ).toEqual([{ field: 'about', issue: 'plainText' }]);
    const long = 'a'.repeat(ONBOARDING_RULES.maxAboutLength + 1);
    expect(issueOf(() => checkProfession({ ...STEP, about: long }, catalogue, {}))).toEqual([
      { field: 'about', issue: 'tooLong' },
    ]);
  });
});
