'use client';

import { useAccountSummary } from '@/features/settings/components/settings-frame';
import { useOwnPhoto } from '@/features/settings/hooks/use-own-profile';

export type OwnProfile = {
  name: string;
  initials: string;
  photoUrl: string | null;
  /** "Medical doctor · Final FRCA". */
  studyLine: string | null;
  bio: string;
  /** "London, United Kingdom". */
  place: string | null;
  posts: number;
  followers: number;
  following: number;
  about: { id: string; label: string; value: string }[];
};

/**
 * The parts of your profile the session already holds: your name, initials and saved photo.
 * The counts and lines come from the API (see ProfilePage); until then they are empty.
 */
export function useOwnProfileView(): OwnProfile {
  const summary = useAccountSummary();
  const { photoUrl } = useOwnPhoto();
  const words = summary.name.split(' ').filter(Boolean);
  const initials = `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  return {
    name: summary.name,
    initials,
    photoUrl,
    studyLine: null,
    bio: '',
    place: null,
    posts: 0,
    followers: 0,
    following: 0,
    about: [],
  };
}
