import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

import { PricingPlans } from './pricing-plans';
import { PublicPageFrame } from './public-page-frame';

/**
 * `/pricing`: anyone can read it. The plans and their US dollar prices come from the public
 * `GET /billing/plans`, the same list Plan & billing shows, so admin edits show here too.
 */
export function PricingPage() {
  const t = useTranslations('Marketing.Pricing');
  return (
    <PublicPageFrame>
      <section className="flex animate-enter flex-col gap-3 rounded-2xl border border-line bg-surface p-5 md:p-8">
        <h1 className="text-h1 font-bold text-fg">{t('title')}</h1>
        <p className="text-body-lg text-fg-secondary">{t('lead')}</p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link href={ROUTES.signUp} className={buttonVariants({ size: 'md' })}>
            {t('signUp')}
          </Link>
          <Link
            href={ROUTES.login}
            className={buttonVariants({ variant: 'secondary', size: 'md' })}
          >
            {t('logIn')}
          </Link>
        </div>
        <Link
          href={ROUTES.howItWorks}
          className="w-fit rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('howItWorks')}
        </Link>
      </section>
      <PricingPlans />
    </PublicPageFrame>
  );
}
