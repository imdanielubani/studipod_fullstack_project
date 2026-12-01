'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

type ExamSummaryCardProps = {
  examName: string;
  /** "Sep 2027" and "September 2027", or null when no month was chosen. */
  monthShort: string | null;
  monthLong: string | null;
  isPrimary: boolean;
  onEdit: () => void;
  onRemove: () => void;
};

const ICON_BUTTON = cn(
  'grid size-10 shrink-0 cursor-pointer place-items-center rounded-md',
  'transition-[background-color,box-shadow] duration-150 ease-out hover:bg-subtle',
  'focus-visible:shadow-focus focus-visible:outline-none',
);

/**
 * A chosen exam collapsed into a card ("Two exams added"): book tile, "{exam} · {Mon YYYY}"
 * with the Primary badge (under the title on phones), the exam month, and edit and remove
 * icon buttons. The icons sit 12px apart; their 40px hit areas overlap slightly.
 */
export function ExamSummaryCard({
  examName,
  monthShort,
  monthLong,
  isPrimary,
  onEdit,
  onRemove,
}: ExamSummaryCardProps) {
  const t = useTranslations('Onboarding.Exam');
  const title = monthShort ? t('cardTitle', { exam: examName, month: monthShort }) : examName;

  return (
    <div className="flex animate-enter items-center gap-3 rounded-lg border border-line bg-canvas p-4">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-md bg-brand-soft"
      >
        <Image
          src="/icons/onboarding/book-20-brand.svg"
          alt=""
          width={20}
          height={20}
          unoptimized
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-col items-start gap-1 md:flex-row md:items-center md:gap-2">
          <p className="min-w-0 text-body-md font-medium text-fg">{title}</p>
          {isPrimary ? (
            <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-info-fg">
              {t('primaryBadge')}
            </span>
          ) : null}
        </div>
        {monthLong ? (
          <p className="text-body-sm text-fg-secondary">{t('cardMeta', { month: monthLong })}</p>
        ) : null}
      </div>
      <div className="-my-2.5 -mr-[11px] flex shrink-0 items-center [&>button+button]:-ml-2.5">
        <button
          type="button"
          onClick={onEdit}
          aria-label={t('editExam', { exam: examName })}
          className={ICON_BUTTON}
        >
          <Image
            src="/icons/onboarding/pen-18-tertiary.svg"
            alt=""
            width={18}
            height={18}
            unoptimized
          />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('removeExam', { exam: examName })}
          className={ICON_BUTTON}
        >
          <Image
            src="/icons/onboarding/trash-18-tertiary.svg"
            alt=""
            width={18}
            height={18}
            unoptimized
          />
        </button>
      </div>
    </div>
  );
}
