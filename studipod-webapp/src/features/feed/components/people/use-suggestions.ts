'use client';

import type { Suggestions } from './people-logic';
import { useLiveSuggestions } from './use-live-people';

/** Suggested for you right now: matched to your exams, without anyone you blocked. */
export function useSuggestions(): Suggestions {
  return useLiveSuggestions(true).suggestions;
}
