import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PageTransition, TransitionAnchor } from '@/components/motion/page-transition';
import { PLACEHOLDER_HREF, ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utilities/cn';

type AuthShellProps = {
  children: ReactNode;
  /** Phones only: show the headline under the logo in the brand band (sign-up default). */
  showMobileHeadline?: boolean;
  /** Vertically centre the content on phones (status screens such as "Connecting"). */
  centreOnMobile?: boolean;
};

/**
 * Authentication layout (design 10 · Authentication & Account).
 * Desktop (1024px+): grey page, white card, brand panel on the left (up to 620px) and the
 * form centred on the right. Tablet (768–1023px): the same card with the brand panel as a
 * full-width banner on top and the form centred below. Phones: white page, a short brand
 * band with the logo, then the form.
 *
 * The brand band (phones), banner (tablet) and panel (desktop) never scroll: the page is
 * exactly the screen's height and only the form column scrolls under them.
 *
 * Under the form, a quiet footer anchors the column: How it works · Pricing · Help on phones
 * (where the brand panel and its links are hidden), and the copyright with Terms and
 * Privacy from tablet up, level with the bottom of the brand panel.
 *
 * Motion: the brand panel stays still between authentication pages while the form fades
 * across; the form's parts rise in one after another (40ms apart) when a screen opens.
 */
export function AuthShell({
  children,
  showMobileHeadline = false,
  centreOnMobile = false,
}: AuthShellProps) {
  const t = useTranslations('Auth.Shell');

  return (
    <PageTransition>
      <div className="flex h-dvh flex-col overflow-hidden bg-surface pb-[env(safe-area-inset-bottom)] md:bg-subtle md:p-8 lg:min-h-[640px] phone-landscape:bg-surface phone-landscape:p-0">
        <div className="flex min-h-0 flex-1 flex-col md:rounded-2xl md:bg-surface md:p-4 md:shadow-elevation-sm lg:flex-row phone-landscape:rounded-none phone-landscape:p-0 phone-landscape:shadow-none">
          {/* Phones: brand band. */}
          <TransitionAnchor name="auth-brand-band">
            <header className="flex shrink-0 flex-col gap-4 px-5 py-6 bg-brand-glow md:hidden phone-landscape:flex">
              <Image
                src="/images/studipod-logo-reverse.png"
                alt={t('logoAlt')}
                width={112}
                height={20}
                preload
                unoptimized
                className="h-auto w-[112px]"
              />
              {showMobileHeadline ? (
                <p className="text-h3 font-semibold text-on-brand">{t('headline')}</p>
              ) : null}
            </header>
          </TransitionAnchor>

          {/* Tablet: banner on top. Desktop: panel on the left. */}
          <TransitionAnchor name="auth-brand-panel">
            <aside className="hidden shrink-0 flex-col gap-10 overflow-hidden rounded-xl p-10 bg-brand-glow md:flex lg:w-[45%] lg:max-w-[620px] lg:justify-between phone-landscape:hidden">
              <div className="flex items-center justify-between">
                <Image
                  src="/images/studipod-logo-reverse.png"
                  alt={t('logoAlt')}
                  width={132}
                  height={23}
                  preload
                  unoptimized
                  className="h-auto w-[132px]"
                />
                <nav aria-label={t('navLabel')}>
                  <ul className="flex gap-6 text-body-md font-medium text-on-sidebar">
                    <li>
                      <Link
                        href={PLACEHOLDER_HREF}
                        className="rounded-sm hover:text-on-brand focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        {t('howItWorks')}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href={PLACEHOLDER_HREF}
                        className="rounded-sm hover:text-on-brand focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        {t('pricing')}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href={PLACEHOLDER_HREF}
                        className="rounded-sm hover:text-on-brand focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        {t('help')}
                      </Link>
                    </li>
                  </ul>
                </nav>
              </div>
              <div className="flex flex-col gap-5">
                <p className="text-display-xl font-bold text-on-brand">{t('headline')}</p>
                <p className="text-body-lg text-on-sidebar">{t('description')}</p>
              </div>
            </aside>
          </TransitionAnchor>

          <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto overscroll-contain px-5 py-6 md:p-10 lg:pt-6 lg:pb-0 phone-landscape:px-5 phone-landscape:py-6">
            <div
              className={cn(
                'flex w-full flex-1 flex-col items-center md:justify-center',
                centreOnMobile && 'justify-center',
              )}
            >
              <div className="flex w-full max-w-[400px] enter-stagger flex-col gap-4">
                {children}
              </div>
            </div>
            <AuthFooter />
          </main>
        </div>
      </div>
    </PageTransition>
  );
}

const FOOTER_LINK =
  'rounded-sm hover:text-fg-secondary focus-visible:shadow-focus focus-visible:outline-none';

/** Phones: How it works · Pricing · Help. Tablet and desktop: © year · Terms · Privacy. */
function AuthFooter() {
  const t = useTranslations('Auth.Shell');
  return (
    <footer className="mt-8 flex w-full max-w-[400px] justify-center text-caption text-fg-tertiary lg:mt-6 lg:pb-4">
      <nav aria-label={t('footerLabel')} className="md:hidden phone-landscape:block">
        <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          <li>
            <Link href={PLACEHOLDER_HREF} className={FOOTER_LINK}>
              {t('howItWorks')}
            </Link>
          </li>
          <li>
            <Link href={PLACEHOLDER_HREF} className={FOOTER_LINK}>
              {t('pricing')}
            </Link>
          </li>
          <li>
            <Link href={PLACEHOLDER_HREF} className={FOOTER_LINK}>
              {t('help')}
            </Link>
          </li>
        </ul>
      </nav>
      <p className="hidden flex-wrap justify-center gap-x-4 gap-y-1 md:flex phone-landscape:hidden">
        <span>{t('copyright', { year: new Date().getFullYear() })}</span>
        <Link href={ROUTES.terms} className={FOOTER_LINK}>
          {t('terms')}
        </Link>
        <Link href={ROUTES.privacy} className={FOOTER_LINK}>
          {t('privacy')}
        </Link>
      </p>
    </footer>
  );
}
