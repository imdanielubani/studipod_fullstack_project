'use client';

import type { Route } from 'next';
import { useRouter, useSearchParams } from 'next/navigation';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { settingsHref } from '../lib/sections';

/** Settings › Profile opened from your profile's Edit profile. */
export const EDIT_FROM_PROFILE_HREF = `${settingsHref('profile')}?from=profile` as Route;

/**
 * Account design: after Edit profile, saving in Settings › Profile returns to your profile.
 * Opened any other way, saving stays on the page.
 */
export function useReturnToProfile() {
  const router = useRouter();
  const isFromProfile = useSearchParams().get('from') === 'profile';
  return () => {
    if (isFromProfile) router.push(SHELL_ROUTES.profile);
  };
}
