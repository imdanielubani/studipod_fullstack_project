'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import styles from './app-icon-view.module.css';

/**
 * The brand-dark backdrop on its own: the first paint of a page that may open on either
 * the splash or the app icon, before the browser can tell which (both share it).
 */
export function LaunchBackdrop() {
  return <div aria-hidden className="fixed inset-0 bg-brand-glow" />;
}

/**
 * What a reload shows while the session is restored from the HttpOnly cookie
 * (`POST /auth/refresh`), once the app has already opened in this tab: the StudiPod app
 * icon on the splash's brand-dark background, springing in and breathing until the page
 * is ready (no fades). The full splash stays for the first open and for slow or offline
 * starts.
 *
 * The icon is the installed app's own icon, precached by the service worker, so it shows
 * with the first paint. It bypasses the image optimiser for the same reason.
 */
export function AppIconView() {
  const t = useTranslations('Common');

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 grid place-items-center bg-brand-glow"
    >
      <span className="sr-only">{t('loading')}</span>
      <Image
        src="/icons/icon-192.png"
        alt=""
        aria-hidden
        width={192}
        height={192}
        preload
        unoptimized
        className={`${styles.icon} size-[88px] rounded-[24px] shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)] md:size-[104px] md:rounded-[28px]`}
      />
    </div>
  );
}
