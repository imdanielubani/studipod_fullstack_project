'use client';

import { useEffect } from 'react';

import { useOwnPhoto } from '@/features/settings/hooks/use-own-profile';
import { useSessionStore } from '@/stores/session-store';

import { isFeedLive } from '../../api';
import { toneFor } from '../../api/adapt';
import { useFeedCache } from '../../lib/feed-cache';
import { ME_ID } from '../../lib/sample-feed';
import type { FeedPerson } from '../../lib/types';

/** The signed-in candidate as the Feed shows them, from their session. */
export function sessionPerson(
  candidate: { id: string; firstName: string; lastName: string },
  exam: string,
): FeedPerson {
  const name = `${candidate.firstName} ${candidate.lastName}`.trim();
  const initials = [candidate.firstName, candidate.lastName]
    .map((part) => part.trim().charAt(0).toUpperCase())
    .join('');
  return {
    id: ME_ID,
    name,
    initials: initials || 'SM',
    tone: toneFor(candidate.id),
    profession: '',
    exam,
    bio: '',
    location: '',
    joined: '',
    relationship: 'you',
    postCount: 0,
    followerCount: 0,
    followingCount: 0,
  };
}

/**
 * With the API, makes sure the Feed knows who `me` is (the composer, "Your reel" and your
 * comments show your name before any of your posts have loaded). Details the API sends later
 * (photo, profession) are kept.
 */
export function useEnsureFeedMe(exam: string): void {
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  // Your own photo (Settings › Profile photo), so your avatar matches the sidebar's.
  const { photoUrl } = useOwnPhoto();
  useEffect(() => {
    if (!isFeedLive() || !candidate) return;
    const known = useFeedCache.getState().people[ME_ID];
    const fromSession = sessionPerson(candidate, exam);
    const photo = photoUrl ?? known?.photoUrl ?? null;
    useFeedCache.getState().remember({
      people: [
        known
          ? {
              ...fromSession,
              ...known,
              name: fromSession.name,
              exam: known.exam || exam,
              photoUrl: photo,
            }
          : { ...fromSession, photoUrl: photo },
      ],
    });
  }, [candidate, exam, photoUrl]);
}
