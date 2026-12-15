import { describe, expect, it } from 'vitest';

import type { OnboardingProgress } from '@/features/onboarding/api';
import { ApiError } from '@/lib/api/api-error';
import {
  aboutProblem,
  changedParts,
  countriesWith,
  isAllowedSessionLength,
  locationAnswerOf,
  photoProblemOf,
  placeOf,
  professionAnswerOf,
  profileDraftOf,
  studyStyleAnswerOf,
} from '@/features/settings/lib/profile-answers';

const PROGRESS: OnboardingProgress = {
  currentStep: 'visibility',
  completedSteps: [],
  summaries: {},
  completion: 90,
  isFinished: true,
  hasPhoto: false,
  photoUrl: null,
  answers: {
    location: {
      countries: ['GB', 'IE'],
      homeCountry: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    },
    profession: {
      professionId: 'medical-doctor',
      educationLevelId: 'postgraduate',
      about: 'Happy to examine.',
    },
    'study-style': { languages: ['en', 'yo'], sessionMinutes: 75, partnerLevel: 'any' },
  },
};

describe('About you', () => {
  it('accepts plain text, even with < and & on their own', () => {
    expect(aboutProblem('I <3 physiology & Q&A, 5 > 3')).toBeNull();
  });

  it('refuses HTML tags and entities, and more than 300 characters', () => {
    expect(aboutProblem('<b>hi</b>')).toBe('html');
    expect(aboutProblem('Tom &amp; Jerry')).toBe('html');
    expect(aboutProblem('a'.repeat(301))).toBe('long');
    expect(aboutProblem(`  ${'a'.repeat(300)}  `)).toBeNull();
  });
});

describe('session length', () => {
  it('allows whole minutes from 5 to 180', () => {
    expect(isAllowedSessionLength(5)).toBe(true);
    expect(isAllowedSessionLength(180)).toBe(true);
    expect(isAllowedSessionLength(4)).toBe(false);
    expect(isAllowedSessionLength(181)).toBe(false);
    expect(isAllowedSessionLength(30.5)).toBe(false);
  });
});

describe('location', () => {
  it('reads the saved place', () => {
    expect(placeOf(PROGRESS)).toEqual({
      country: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    });
    expect(placeOf({ ...PROGRESS, answers: {} })).toEqual({
      country: null,
      regionId: null,
      timezone: null,
    });
  });

  it('puts the new home country first and keeps the others, up to five', () => {
    expect(countriesWith('US', ['GB', 'IE'])).toEqual(['US', 'GB', 'IE']);
    expect(countriesWith('GB', ['GB', 'IE'])).toEqual(['GB', 'IE']);
    expect(countriesWith('US', ['GB', 'IE', 'NG', 'GH', 'CA'])).toHaveLength(5);
  });

  it('builds the answer only when the place is complete', () => {
    const saved = PROGRESS.answers.location;
    expect(
      locationAnswerOf({ country: 'US', regionId: 'florida', timezone: 'America/Chicago' }, saved),
    ).toEqual({
      countries: ['US', 'GB', 'IE'],
      homeCountry: 'US',
      regionId: 'florida',
      timezone: 'America/Chicago',
    });
    expect(locationAnswerOf({ country: 'US', regionId: null, timezone: null }, saved)).toBeNull();
  });
});

describe('profile', () => {
  it('reads the saved answers, with a custom length when it is not a preset', () => {
    expect(profileDraftOf(PROGRESS, 'medical')).toEqual({
      categoryId: 'medical',
      professionId: 'medical-doctor',
      educationId: 'postgraduate',
      about: 'Happy to examine.',
      sessionLength: 75,
      isCustomLength: true,
      studyLanguage: 'en',
      partnerLevel: 'any',
    });
  });

  it('starts from the onboarding defaults when nothing is saved', () => {
    expect(profileDraftOf({ ...PROGRESS, answers: {} })).toMatchObject({
      professionId: null,
      about: '',
      sessionLength: 60,
      isCustomLength: false,
      studyLanguage: null,
      partnerLevel: 'similar',
    });
  });

  it('sends a trimmed About you, or null to clear it', () => {
    const draft = profileDraftOf(PROGRESS);
    expect(professionAnswerOf({ ...draft, about: '  Hi  ' }).about).toBe('Hi');
    expect(professionAnswerOf({ ...draft, about: '   ' }).about).toBeNull();
  });

  it('keeps the other languages after the main one', () => {
    const draft = { ...profileDraftOf(PROGRESS), studyLanguage: 'yo', sessionLength: 45 };
    expect(studyStyleAnswerOf(draft, PROGRESS.answers['study-style'])).toEqual({
      languages: ['yo', 'en'],
      sessionMinutes: 45,
      partnerLevel: 'any',
    });
    expect(studyStyleAnswerOf({ ...draft, studyLanguage: null }, undefined)).toBeNull();
  });

  it('says which answers changed', () => {
    const saved = profileDraftOf(PROGRESS);
    expect(changedParts(saved, saved)).toEqual({ profession: false, studyStyle: false });
    expect(changedParts({ ...saved, about: 'New' }, saved)).toEqual({
      profession: true,
      studyStyle: false,
    });
    expect(changedParts({ ...saved, partnerLevel: 'similar' }, saved)).toEqual({
      profession: false,
      studyStyle: true,
    });
  });
});

describe('photo errors', () => {
  it('maps the API codes', () => {
    const error = (code: string) => new ApiError({ status: 400, code, message: '' });
    expect(photoProblemOf(error('PHOTO_TOO_LARGE'))).toBe('size');
    expect(photoProblemOf(error('PHOTO_UNSUPPORTED_TYPE'))).toBe('type');
    expect(photoProblemOf(error('PHOTO_TOO_SMALL'))).toBe('small');
    expect(photoProblemOf(error('NETWORK_ERROR'))).toBe('upload');
    expect(photoProblemOf(new Error('x'))).toBe('upload');
  });
});
