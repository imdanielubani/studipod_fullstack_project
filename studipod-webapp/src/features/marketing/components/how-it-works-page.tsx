import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

import { PublicPageFrame } from './public-page-frame';
import { SupportEmail } from './support-email';

export const HOW_IT_WORKS_STEPS = [
  'signUp',
  'exam',
  'partners',
  'sessions',
  'groups',
  'messages',
  'resources',
  'help',
] as const;

/** Where "Help" and "Contact support" lead from the sign-in pages: `/how-it-works#help`. */
export const HELP_SECTION_ID = 'help';

/** `/how-it-works`: what StudiPod does today, step by step. Anyone can read it. */
export function HowItWorksPage() {
  const t = useTranslations('Marketing.HowItWorks');
  return (
    <PublicPageFrame>
      <header className="flex flex-col gap-2">
        <h1 className="animate-rise text-h1 font-bold text-fg">{t('title')}</h1>
        <p className="animate-rise text-body-lg text-fg-secondary">{t('lead')}</p>
      </header>
      <ol className="flex flex-col gap-3">
        {HOW_IT_WORKS_STEPS.map((step, index) => (
          <li
            key={step}
            className="flex animate-enter gap-4 rounded-2xl border border-line bg-surface p-4 md:p-5"
          >
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-body-md font-semibold text-link"
            >
              {index + 1}
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-h4 font-semibold text-fg">
                <span className="sr-only">{t('stepLabel', { number: index + 1 })}: </span>
                {t(`steps.${step}.title`)}
              </h2>
              <p className="text-body-md text-fg-secondary">{t(`steps.${step}.body`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <section
        id={HELP_SECTION_ID}
        aria-labelledby="how-it-works-help"
        className="flex scroll-mt-6 flex-col gap-2 rounded-2xl border border-line bg-surface p-4 md:p-5"
      >
        <h2 id="how-it-works-help" className="text-h4 font-semibold text-fg">
          {t('helpTitle')}
        </h2>
        <p className="text-body-md text-fg-secondary">{t('helpBody')}</p>
        <SupportEmail />
      </section>
      <section
        aria-labelledby="how-it-works-start"
        className="flex flex-col gap-3 rounded-2xl bg-surface p-4 md:p-5"
      >
        <h2 id="how-it-works-start" className="text-h4 font-semibold text-fg">
          {t('ctaTitle')}
        </h2>
        <p className="text-body-md text-fg-secondary">{t('ctaBody')}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={ROUTES.signUp} className={buttonVariants({ size: 'md' })}>
            {t('ctaSignUp')}
          </Link>
          <Link
            href={ROUTES.login}
            className={buttonVariants({ variant: 'secondary', size: 'md' })}
          >
            {t('ctaLogIn')}
          </Link>
        </div>
      </section>
    </PublicPageFrame>
  );
}
