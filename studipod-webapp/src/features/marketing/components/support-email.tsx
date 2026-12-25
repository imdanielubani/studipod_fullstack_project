'use client';

import { useTranslations } from 'next-intl';

import { usePublicSupportEmail } from '../api/public-support';

/** The support address as a mail link, for visitors who aren't signed in. */
export function SupportEmail() {
  const t = useTranslations('Marketing.HowItWorks');
  const query = usePublicSupportEmail();
  if (query.isPending) {
    return <p className="text-body-md text-fg-secondary">{t('helpEmailLoading')}</p>;
  }
  const email = query.data ?? null;
  if (!email) return <p className="text-body-md text-fg-secondary">{t('helpEmailMissing')}</p>;
  return (
    <a
      href={`mailto:${email}`}
      className="w-fit rounded-sm text-body-md font-semibold text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      {email}
    </a>
  );
}
