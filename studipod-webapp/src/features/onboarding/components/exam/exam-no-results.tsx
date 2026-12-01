'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/**
 * Exam search found nothing ("Search with no results"): search icon (not on phones), the
 * query, a short explanation and "Request this exam", which opens the request popup.
 */
export function ExamNoResults({
  query,
  onRequest,
}: {
  query: string;
  onRequest: (name: string) => void;
}) {
  const t = useTranslations('Onboarding.Exam');

  return (
    <div className="flex animate-fade-in flex-col items-center gap-2 px-4 py-5 text-center">
      <Image
        src="/icons/onboarding/search-24-tertiary.svg"
        alt=""
        width={24}
        height={24}
        unoptimized
        className="hidden size-6 md:block"
      />
      <p className="text-body-md font-medium text-fg">
        {t('noResultsTitle', { query: query.trim() })}
      </p>
      <p className="text-body-sm text-fg-secondary">{t('noResultsBody')}</p>
      <Button
        variant="secondary"
        onClick={() => onRequest(query.trim())}
        className="w-full md:w-auto"
      >
        {t('noResultsAction')}
      </Button>
    </div>
  );
}
