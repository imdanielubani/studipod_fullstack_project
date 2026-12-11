import { describe, expect, it } from 'vitest';

import {
  describeServerIssue,
  isValidPhone,
  profileFormSchema,
  profileUpdateFromValues,
} from './profile-schema';

const MASKED = '+234 803 ••• 4214';
const valid = {
  firstName: 'Daniel',
  lastName: 'Ubani',
  displayName: 'Daniel Ubani',
  jobTitle: 'Platform Lead',
  phone: MASKED,
};

describe('profileFormSchema', () => {
  const schema = profileFormSchema(MASKED);

  it('accepts the saved profile, including the masked phone', () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it('asks for at least 2 characters in a display name', () => {
    const result = schema.safeParse({ ...valid, displayName: 'D' });
    expect(result.error?.issues[0]?.message).toBe('Use at least 2 characters.');
  });

  it('asks for a full international phone number', () => {
    const result = schema.safeParse({ ...valid, phone: '+234 803' });
    expect(result.error?.issues[0]?.message).toBe('Enter the full number, e.g. +234 803 123 4214.');
  });

  it('requires first and last names', () => {
    const result = schema.safeParse({ ...valid, firstName: '  ', lastName: '' });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'Enter your first name.',
      'Enter your last name.',
    ]);
  });
});

describe('isValidPhone', () => {
  it('needs a leading + and 8 to 15 digits', () => {
    expect(isValidPhone('+234 803 123 4214')).toBe(true);
    expect(isValidPhone('+44 (0)20 7946-0958')).toBe(true);
    expect(isValidPhone('0803 123 4214')).toBe(false);
    expect(isValidPhone('+234 803')).toBe(false);
  });
});

describe('profileUpdateFromValues', () => {
  it('leaves an unchanged (masked) phone out of the update', () => {
    expect(profileUpdateFromValues(valid, MASKED)).toEqual({
      firstName: 'Daniel',
      lastName: 'Ubani',
      displayName: 'Daniel Ubani',
      jobTitle: 'Platform Lead',
    });
  });

  it('sends a new phone, and null for cleared optional fields', () => {
    expect(
      profileUpdateFromValues(
        { ...valid, displayName: '', jobTitle: '', phone: '+234 803 123 4214' },
        MASKED,
      ),
    ).toEqual({
      firstName: 'Daniel',
      lastName: 'Ubani',
      displayName: null,
      jobTitle: null,
      phone: '+234 803 123 4214',
    });
    expect(profileUpdateFromValues({ ...valid, phone: '' }, MASKED).phone).toBeNull();
  });
});

describe('describeServerIssue', () => {
  it('turns the backend rule names into sentences', () => {
    expect(describeServerIssue('maxLength')).toBe('This is too long.');
    expect(describeServerIssue('isInternationalPhone')).toBe(
      'Enter the full number, e.g. +234 803 123 4214.',
    );
  });

  it('falls back for rules it does not know', () => {
    expect(describeServerIssue('somethingNew')).toBe('Check this field.');
  });
});
