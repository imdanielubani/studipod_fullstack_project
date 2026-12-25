import { isApiError } from '@/services/http/api-error';

import { LEGAL_ERROR_CODES as CODES } from '../api/contract';

/** What went wrong with a legal document change, in words, or null for other errors. */
export function legalProblem(error: unknown): string | null {
  if (!isApiError(error)) return null;
  switch (error.code) {
    case CODES.draftChanged:
      return 'Someone else saved this draft while you were working. Load the latest draft, then make your changes again.';
    case CODES.nothingToPublish:
      return 'Candidates already read this text. Change the draft before publishing.';
    case CODES.tooLarge:
      return 'The text is longer than 100 KB. Shorten it, then save again.';
    case CODES.cannotNotify:
      return 'Only the Terms of service and Privacy policy can tell users when they change.';
    default:
      return null;
  }
}

export const isDraftChanged = (error: unknown): boolean =>
  isApiError(error) && error.code === CODES.draftChanged;
