'use client';

import { useMemo } from 'react';

import { useFeedStore } from '../../lib/feed-store';
import { suggestionsFor, type Suggestions } from './people-logic';
import { useSuggestionExams } from './people-store';

/** Suggested for you right now: matched to your exams, without anyone you blocked. */
export function useSuggestions(): Suggestions {
  const exams = useSuggestionExams((state) => state.exams);
  const blocked = useFeedStore((state) => state.blocked);
  return useMemo(() => suggestionsFor({ exams, blocked }), [exams, blocked]);
}
