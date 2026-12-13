'use client';

import type { Route } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useAfterOnboardingPath } from '../../hooks/use-return-path';
import { editFromSetupRoute } from '../../lib/steps';
import { FinishFrame } from './finish-frame';

type Suggestion = { icon: string; label: string; href: Route };

/**
 * No matches yet (design: empty All set): a users badge that pops in, the explanation, and
 * two ways to get matched sooner. Each opens its step with the saved answers; saving there
 * runs the matching again and comes back here, and Back returns without changes. The
 * dashboard (or the page they wanted before set-up) is the only action.
 */
export function NoMatchesView({ examName }: { examName: string | null }) {
  const t = useTranslations('Onboarding.Finish.Empty');
  const after = useAfterOnboardingPath();

  const suggestions: Suggestion[] = [
    {
      icon: '/icons/onboarding/calendar-16-brand.svg',
      label: t('changeDays'),
      href: editFromSetupRoute('exam-days'),
    },
    {
      icon: '/icons/onboarding/users-16-brand.svg',
      label: t('everyone'),
      href: editFromSetupRoute('visibility'),
    },
  ];

  return (
    <FinishFrame
      action={{
        label: after.isReturning ? t('continue') : t('dashboard'),
        href: after.href,
        onClick: after.onLeave,
      }}
    >
      {/* The wrapper takes part in the stagger; the badge itself pops. */}
      <span aria-hidden className="shrink-0">
        <span className="grid size-20 animate-pop place-items-center rounded-full bg-brand-soft">
          <Image
            src="/icons/onboarding/users-40-brand.svg"
            alt=""
            width={40}
            height={40}
            unoptimized
          />
        </span>
      </span>
      <h1 className="text-h2 font-semibold text-fg md:text-h1 md:font-bold">{t('title')}</h1>
      <p className="text-body-lg text-fg-secondary">
        {examName ? t('body', { exam: examName }) : t('bodyNoExam')}
      </p>
      <section
        aria-labelledby="get-matched-sooner"
        className="flex w-full flex-col items-start gap-3 rounded-xl border border-line bg-canvas px-5 py-4 text-left"
      >
        <h2 id="get-matched-sooner" className="text-body-md font-medium text-fg">
          {t('soonerTitle')}
        </h2>
        <ul className="flex flex-col items-start gap-3">
          {suggestions.map((suggestion) => (
            <li key={suggestion.icon}>
              <Link
                href={suggestion.href}
                className="inline-flex items-center gap-1 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                <Image src={suggestion.icon} alt="" width={16} height={16} unoptimized />
                {suggestion.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </FinishFrame>
  );
}
