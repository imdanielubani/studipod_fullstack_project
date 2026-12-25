import { isApiError } from '@/services/http/api-error';

import { HELP_ERROR_CODES as CODES } from '../api/contract';

const PROBLEMS: Readonly<Record<string, string>> = {
  [CODES.draftChanged]:
    'Someone else saved this draft while you were working. Load the latest draft, then make your changes again.',
  [CODES.nothingToPublish]:
    'Candidates already read this text. Change the draft before publishing.',
  [CODES.tooLarge]: 'The text is longer than 100 KB. Shorten it, then save again.',
  [CODES.incomplete]: 'Add a summary and the text, save the draft, then publish.',
  [CODES.notPublished]: 'This article isn’t published, so there’s nothing to unpublish.',
  [CODES.slugTaken]: 'Another article already uses this address. Choose a different one.',
  [CODES.keyTaken]: 'Another topic already has this name. Choose a different one.',
  [CODES.topicNotEmpty]: 'Move or delete this topic’s articles first.',
  [CODES.orderMismatch]:
    'The list changed while you were reordering it. Reload the page and try again.',
  [CODES.unknownRelated]: 'One of the related articles no longer exists. Choose them again.',
  [CODES.tooMany]: 'This list is full. Remove something before adding more.',
};

/** What went wrong with a Help centre change, in words, or null for other errors. */
export function helpProblem(error: unknown): string | null {
  if (!isApiError(error)) return null;
  return PROBLEMS[error.code] ?? null;
}

export const isDraftChanged = (error: unknown): boolean =>
  isApiError(error) && error.code === CODES.draftChanged;
