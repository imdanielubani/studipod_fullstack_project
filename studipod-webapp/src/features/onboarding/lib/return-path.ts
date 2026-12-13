import type { Route } from 'next';

import { safeNextPath } from '@/constants/routes';

/**
 * The app page a candidate wanted while onboarding was still to finish (a typed URL, a
 * bookmark, an email link), so finishing can take them there instead of Home. Kept for this
 * tab only, with the candidate's id, so another account signing in here never inherits it.
 */
const RETURN_PATH_KEY = 'studipod.onboarding.return-path';

type StoredReturnPath = { candidateId: string; path: string };

/** Remembers `path` when it is a safe same-site path; anything else is ignored. */
export function rememberReturnPath(candidateId: string, path: string | null | undefined): void {
  const safe = safeNextPath(path);
  if (!safe) return;
  try {
    const value: StoredReturnPath = { candidateId, path: safe };
    window.sessionStorage.setItem(RETURN_PATH_KEY, JSON.stringify(value));
  } catch {
    // Storage blocked: finishing simply leads to Home.
  }
}

/** The remembered page for this candidate, checked again on the way out, or null. */
export function readReturnPath(candidateId: string | null | undefined): Route | null {
  if (!candidateId) return null;
  try {
    const raw = window.sessionStorage.getItem(RETURN_PATH_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredReturnPath>;
    if (value.candidateId !== candidateId) return null;
    return safeNextPath(value.path);
  } catch {
    return null;
  }
}

/** Forgets the remembered page once the candidate has been taken there. */
export function forgetReturnPath(): void {
  try {
    window.sessionStorage.removeItem(RETURN_PATH_KEY);
  } catch {
    // Nothing to forget.
  }
}
