'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { notify } from '@/components/ui/toast';

import { RETRY_DELAY_MS, type ProfilePreview } from './profile-preview';

export type ProfileStatus = 'loading' | 'error' | 'ready';

const initialStatus = (preview: ProfilePreview): ProfileStatus =>
  preview === 'loading' ? 'loading' : preview === 'error' ? 'error' : 'ready';

/**
 * Whether the profile shows, is loading or couldn't load. The sample always has the profile,
 * so loading and the error only come from `?preview=`; Try again loads it briefly and shows it.
 */
export function useProfileStatus(preview: ProfilePreview): {
  status: ProfileStatus;
  retry: () => void;
} {
  const [status, setStatus] = useState<ProfileStatus>(() => initialStatus(preview));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const retry = () => {
    setStatus('loading');
    timer.current = setTimeout(() => setStatus('ready'), RETRY_DELAY_MS);
  };
  return { status, retry };
}

/** Sample recipients for the "Profile sent" confirmation the Share popup sends. */
const SAMPLE_RECIPIENT = 'Sarah Kelly';

/**
 * `?preview=report-sent` and `?preview=profile-sent` show the confirmations the Report and
 * Share popups send after they close (design "Report sent (toast)", "Toast, profile sent").
 */
export function usePreviewToast(preview: ProfilePreview): void {
  const t = useTranslations('Feed.ProfileToasts');
  const hasShown = useRef(false);
  useEffect(() => {
    if (hasShown.current) return;
    if (preview !== 'report-sent' && preview !== 'profile-sent') return;
    hasShown.current = true;
    notify.success({
      id: `profile-${preview}`,
      title:
        preview === 'report-sent' ? t('reportSent') : t('profileSent', { name: SAMPLE_RECIPIENT }),
      dismissLabel: t('dismiss'),
    });
  }, [preview, t]);
}
