import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PageTransition, TransitionAnchor } from '@/components/motion/page-transition';
import { PLACEHOLDER_HREF } from '@/constants/routes';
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
      <div className="flex min-h-dvh flex-col bg-surface pb-[env(safe-area-inset-bottom)] md:bg-subtle md:p-8 lg:h-dvh lg:min-h-[640px] phone-landscape:bg-surface phone-landscape:p-0">
        <div className="flex flex-1 flex-col md:rounded-2xl md:bg-surface md:p-4 md:shadow-elevation-sm lg:flex-row phone-landscape:rounded-none phone-landscape:p-0 phone-landscape:shadow-none">
          {/* Phones: brand band. */}
          <TransitionAnchor name="auth-brand-band">
            <header className="flex flex-col gap-4 px-5 py-6 bg-brand-glow md:hidden phone-landscape:flex">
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

          <main
            className={cn(
              'flex flex-1 flex-col items-center px-5 py-6 md:justify-center md:p-10 lg:overflow-y-auto lg:py-6 phone-landscape:px-5 phone-landscape:py-6',
              centreOnMobile && 'justify-center',
            )}
          >
            <div className="flex w-full max-w-[400px] enter-stagger flex-col gap-4">{children}</div>
          </main>
        </div>
      </div>
    </PageTransition>
  );
}
