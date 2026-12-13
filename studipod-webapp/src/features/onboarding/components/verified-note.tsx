'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { useSessionStore } from '@/stores/session-store';

/**
 * Dismissed notes, remembered on this device by candidate id (never the email), so the note
 * doesn't come back on a later visit to Welcome.
 */
const DISMISSED_KEY = 'studipod.onboarding.verified-note-dismissed';

function isDismissedFor(candidateId: string): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === candidateId;
  } catch {
    return false;
  }
}

function rememberDismissed(candidateId: string): void {
  try {
    window.localStorage.setItem(DISMISSED_KEY, candidateId);
  } catch {
    // Storage blocked: the note stays hidden until the page reloads.
  }
}

/**
 * "Your email … is verified", on the first onboarding screen (Welcome) only: a small
 * success note with a check, and "Signed in with Google / Apple" when the candidate just
 * used one. Shown only for a verified email, and only until it is dismissed or Welcome is
 * done. It rises in and the check pops; under reduced motion it simply appears.
 */
export function VerifiedNote({ isWelcomeDone }: { isWelcomeDone: boolean }) {
  const t = useTranslations('Onboarding.Welcome.Verified');
  const candidate = useSessionStore((state) => state.session?.candidate);
  const provider = useSessionStore((state) => state.signInProvider);
  const candidateId = candidate?.id ?? '';
  const [isDismissed, setIsDismissed] = useState(() =>
    candidateId ? isDismissedFor(candidateId) : false,
  );

  if (!candidate?.emailVerified || isWelcomeDone || isDismissed) return null;

  const dismiss = () => {
    rememberDismissed(candidate.id);
    setIsDismissed(true);
  };

  return (
    <div
      role="status"
      className="flex animate-enter items-start gap-3 rounded-lg border border-success-subtle bg-success-bg py-3 pr-2 pl-3 md:pl-4"
    >
      <span
        aria-hidden
        className="mt-0.5 grid size-6 shrink-0 animate-pop place-items-center rounded-full bg-surface"
      >
        <Image
          src="/icons/onboarding/check-bold-14-success.svg"
          alt=""
          width={14}
          height={14}
          unoptimized
        />
      </span>
      <p className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
        <span className="text-body-md font-medium text-fg">
          {t.rich('title', {
            email: candidate.email,
            address: (chunks) => <span className="break-all">{chunks}</span>,
          })}
        </span>
        {provider ? (
          <span className="text-body-sm text-fg-secondary">
            {provider === 'google' ? t('google') : t('apple')}
          </span>
        ) : null}
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t('dismiss')}
        className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary transition-colors hover:text-fg-secondary focus-visible:shadow-focus focus-visible:outline-none"
      >
        <ShellIcon name="x" size={16} />
      </button>
    </div>
  );
}
