'use client';

import { useMemo } from 'react';

import { isFeedLive } from '../../api';
import { useFeedStore } from '../../lib/feed-store';
import { suggestionsFor, type Suggestions } from './people-logic';
import { useSuggestionExams } from './people-store';
import { useLiveSuggestions } from './use-live-people';

/** Suggested for you right now: matched to your exams, without anyone you blocked. */
export function useSuggestions(): Suggestions {
  const isLive = isFeedLive();
  const exams = useSuggestionExams((state) => state.exams);
  const blocked = useFeedStore((state) => state.blocked);
  const live = useLiveSuggestions(isLive);
  const sample = useMemo(() => suggestionsFor({ exams, blocked }), [exams, blocked]);
  return isLive ? live.suggestions : sample;
}
