import Image from 'next/image';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

const FOOTER_LINK =
  'rounded-sm hover:text-fg focus-visible:shadow-focus focus-visible:outline-none';

/** The frame of pages anyone can read: logo, Log in and Sign up, the content and a footer. */
export function PublicPageFrame({ children }: { children: ReactNode }) {
  const t = useTranslations('Marketing');
  return (
    <div className="flex min-h-dvh flex-col bg-subtle pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <Link
            href={ROUTES.splash as Route}
            aria-label={t('home')}
            className="rounded focus-visible:shadow-focus focus-visible:outline-none"
          >
            <Image
              src="/images/studipod-logo.png"
              alt={t('logoAlt')}
              width={112}
              height={20}
              unoptimized
              className="h-auto w-[112px]"
            />
          </Link>
          <nav className="flex items-center gap-2">
            <Link
              href={ROUTES.login}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('logIn')}
            </Link>
            <Link href={ROUTES.signUp} className={buttonVariants({ size: 'sm' })}>
              {t('signUp')}
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-6 md:py-10">
        {children}
      </main>
      <footer className="border-t border-line bg-surface">
        <nav
          aria-label={t('footerLabel')}
          className="mx-auto flex max-w-3xl flex-wrap gap-x-5 gap-y-2 px-5 py-4 text-body-sm text-fg-secondary"
        >
          <span>{t('copyright', { year: new Date().getFullYear() })}</span>
          <Link href={ROUTES.howItWorks} className={FOOTER_LINK}>
            {t('howItWorks')}
          </Link>
          <Link href={ROUTES.pricing} className={FOOTER_LINK}>
            {t('pricing')}
          </Link>
          <Link href={ROUTES.terms} className={FOOTER_LINK}>
            {t('terms')}
          </Link>
          <Link href={ROUTES.privacy} className={FOOTER_LINK}>
            {t('privacy')}
          </Link>
        </nav>
      </footer>
    </div>
  );
}
