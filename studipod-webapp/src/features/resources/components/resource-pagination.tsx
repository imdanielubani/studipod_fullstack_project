'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/** Page N of M with Previous and Next (only when there is more than one page). */
export function ResourcePagination({
  page,
  pages,
  total,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const t = useTranslations('Resources.pagination');
  if (pages <= 1) return null;
  return (
    <nav aria-label={t('label')} className="flex flex-wrap items-center justify-between gap-3">
      <p aria-live="polite" className="text-body-sm text-fg-secondary">
        {t('showing', { page, pages, total })}
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="max-md:h-11 max-md:px-4"
        >
          {t('previous')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          className="max-md:h-11 max-md:px-4"
        >
          {t('next')}
        </Button>
      </div>
    </nav>
  );
}
