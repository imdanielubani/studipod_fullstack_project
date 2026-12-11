import { isApiError } from '@/services/http/api-error';

import {
  EMAIL_SETTINGS_ERROR_CODES as CODES,
  imageProblemSchema,
  templateProblemSchema,
  type Audience,
  type TemplateProblem,
} from '../api/contract';

export const AUDIENCE_LABELS: Record<Audience, { tab: string; short: string; who: string }> = {
  candidate: { tab: 'Candidates (webapp)', short: 'Candidates', who: 'candidates in the webapp' },
  staff: { tab: 'Staff (admin)', short: 'Staff', who: 'staff in the admin dashboard' },
};

/** The template that previews branding changes for each audience. */
export const BRANDING_PREVIEW_TEMPLATE: Record<Audience, string> = {
  candidate: 'candidate.verify-email',
  staff: 'staff.sign-in-code',
};

export const isAudience = (value: string | null | undefined): value is Audience =>
  value === 'candidate' || value === 'staff';

/** "11 Dec 2026" */
export function formatEditedDay(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

/** "Edited by Daniel Ubani, 11 Dec 2026" or "Default wording". */
export function editedLine(summary: {
  customised: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}): string {
  if (!summary.customised || !summary.updatedAt) return 'Default wording';
  const day = formatEditedDay(summary.updatedAt);
  return summary.updatedBy ? `Edited by ${summary.updatedBy}, ${day}` : `Edited ${day}`;
}

/** Why a field can't be saved, from an EMAIL_TEMPLATE_INVALID error. */
export function templateProblemOf(error: unknown): TemplateProblem | null {
  if (!isApiError(error) || error.code !== CODES.templateInvalid) return null;
  const parsed = templateProblemSchema.safeParse(error.meta);
  return parsed.success ? parsed.data : null;
}

export function templateProblemMessage(problem: TemplateProblem): string {
  switch (problem.problem) {
    case 'REQUIRED':
      return 'This can’t be empty.';
    case 'TOO_LONG':
      return `Keep it to ${(problem.maxLength ?? 0).toLocaleString('en-GB')} characters.`;
    case 'UNKNOWN_VARIABLE':
      return `{{${problem.variable ?? ''}}} isn’t a placeholder this email has. Use one of the chips.`;
    case 'UNKNOWN_FIELD':
      return 'This email changed. Refresh the page and try again.';
  }
}

/** A sentence for an image upload or removal that failed. */
export function imageErrorMessage(error: unknown, kind: 'logo' | 'banner'): string {
  if (!isApiError(error)) return 'We couldn’t upload the image. Try again.';
  if (error.code === CODES.imageTooLarge) return 'Choose an image of 5 MB or less.';
  if (error.code === CODES.imageMissing) return 'Choose an image to upload.';
  if (error.code === CODES.storageUnavailable) {
    return 'Image storage isn’t available right now. Try again later.';
  }
  if (error.code === CODES.imageInvalid) {
    const problem = imageProblemSchema.safeParse(error.meta);
    if (problem.success && problem.data.problem === 'TOO_SMALL') {
      return kind === 'logo'
        ? 'The logo must be at least 120 pixels wide.'
        : 'The banner must be at least 600 × 180 pixels.';
    }
    if (problem.success && problem.data.problem === 'UNSUPPORTED_FORMAT') {
      return 'Use a PNG, JPG or WebP image.';
    }
    return 'This file isn’t an image we can read. Try another one.';
  }
  return error.isNetworkError
    ? 'We couldn’t reach StudiPod. Check your connection and try again.'
    : 'We couldn’t upload the image. Try again.';
}

/** A request reference to quote, when the backend sent one. */
export const referenceOf = (error: unknown) => (isApiError(error) ? error.requestId : undefined);
