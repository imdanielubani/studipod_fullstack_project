'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

/** Gently pulsing placeholder for a field while the exams load (opacity only). */
function FieldSkeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-body-md font-medium text-fg">{label}</span>
      <span
        aria-hidden
        className="h-12 w-full rounded-md bg-subtle motion-safe:animate-pulse md:h-11"
      />
    </div>
  );
}

/** "Loading exams" state: labels, two skeletons and a spinner line; the links are hidden. */
export function ExamLoading({ message }: { message: string }) {
  const t = useTranslations('Onboarding.Exam');

  return (
    <div className="flex flex-col gap-6" aria-busy>
      <FieldSkeleton label={t('examLabel')} />
      <FieldSkeleton label={t('monthLabel')} />
      <p role="status" className="flex items-center gap-2 text-body-sm text-fg-secondary">
        <Image
          src="/icons/onboarding/spinner-16-brand.svg"
          alt=""
          width={16}
          height={16}
          unoptimized
          className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
        />
        {message}
      </p>
    </div>
  );
}
