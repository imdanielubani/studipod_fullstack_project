import { z } from 'zod';

import type { AccountProfile, ProfileUpdate } from '../api/contract';

export const NAME_MAX_LENGTH = 50;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 60;
export const JOB_TITLE_MAX_LENGTH = 80;
const PHONE_MIN_DIGITS = 8;
const PHONE_MAX_DIGITS = 15;

/** International format: a leading + then 8–15 digits; spaces, dots, dashes and brackets allowed. */
export function isValidPhone(value: string): boolean {
  if (!/^\+[\d\s().-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= PHONE_MIN_DIGITS && digits <= PHONE_MAX_DIGITS;
}

/**
 * The saved phone number arrives masked ("+234 803 ••• 4214"). While the field
 * still shows that masked value the number is unchanged and is not sent.
 */
export function profileFormSchema(savedPhoneMasked: string | null) {
  const name = (field: string) =>
    z
      .string()
      .trim()
      .min(1, `Enter your ${field}.`)
      .max(NAME_MAX_LENGTH, `Use at most ${NAME_MAX_LENGTH} characters.`);

  return z.object({
    firstName: name('first name'),
    lastName: name('last name'),
    displayName: z
      .string()
      .trim()
      .max(DISPLAY_NAME_MAX_LENGTH, `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`)
      .refine(
        (value) => value.length === 0 || value.length >= DISPLAY_NAME_MIN_LENGTH,
        `Use at least ${DISPLAY_NAME_MIN_LENGTH} characters.`,
      ),
    jobTitle: z
      .string()
      .trim()
      .max(JOB_TITLE_MAX_LENGTH, `Use at most ${JOB_TITLE_MAX_LENGTH} characters.`),
    phone: z
      .string()
      .trim()
      .refine(
        (value) => value.length === 0 || value === savedPhoneMasked || isValidPhone(value),
        'Enter the full number, e.g. +234 803 123 4214.',
      ),
  });
}

/**
 * The backend reports the rule a field broke (for example "maxLength"), not a
 * sentence. These are the rules its profile validation can report.
 */
const SERVER_ISSUE_MESSAGES: Readonly<Record<string, string>> = {
  isNotEmpty: 'This field is required.',
  minLength: 'This is too short.',
  maxLength: 'This is too long.',
  isString: 'Enter text here.',
  isInternationalPhone: 'Enter the full number, e.g. +234 803 123 4214.',
};

export function describeServerIssue(issue: string): string {
  return SERVER_ISSUE_MESSAGES[issue] ?? 'Check this field.';
}

export type ProfileFormValues = z.infer<ReturnType<typeof profileFormSchema>>;

export function formValuesFromProfile(profile: AccountProfile): ProfileFormValues {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    displayName: profile.displayName ?? '',
    jobTitle: profile.jobTitle ?? '',
    phone: profile.phoneMasked ?? '',
  };
}

/** The update to send: empty optional fields become null; an unchanged phone is left out. */
export function profileUpdateFromValues(
  values: ProfileFormValues,
  savedPhoneMasked: string | null,
): ProfileUpdate {
  const update: ProfileUpdate = {
    firstName: values.firstName,
    lastName: values.lastName,
    displayName: values.displayName || null,
    jobTitle: values.jobTitle || null,
  };
  const phone = values.phone || null;
  return phone === savedPhoneMasked ? update : { ...update, phone };
}
