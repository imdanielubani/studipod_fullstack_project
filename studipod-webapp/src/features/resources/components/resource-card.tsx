'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Pill } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';

import type { Resource } from '../api';
import { formatSize } from '../lib/resource-files';
import {
  addedDate,
  CARD,
  FileTypeTile,
  resourceHref,
  UploaderLine,
  useScopeLabel,
} from './resource-bits';

/**
 * One resource in the library or My uploads: the type tile, title (opens its page), what
 * it's for, who added it, size, date and downloads, and Download. Removed ones (only in My
 * uploads) say so and can't be downloaded.
 */
export function ResourceCard({
  resource,
  isDownloading,
  onDownload,
  actions,
}: {
  resource: Resource;
  isDownloading: boolean;
  onDownload: (resource: Resource) => void;
  /** My uploads: Edit and Delete beside Download. */
  actions?: ReactNode;
}) {
  const t = useTranslations('Resources');
  const scopeLabel = useScopeLabel();
  const isRemoved = resource.status === 'removed';
  return (
    <article
      className={cn(
        CARD,
        'group relative flex min-w-0 flex-col gap-3 p-4 transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong md:p-5',
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <FileTypeTile kind={resource.kind} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="text-body-md font-semibold break-words text-fg">
            <Link
              href={resourceHref(resource.id)}
              className="rounded-sm after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:shadow-focus"
            >
              {resource.title}
            </Link>
          </h3>
          <p className="truncate text-body-sm text-link">{scopeLabel(resource)}</p>
        </div>
      </div>
      {resource.description ? (
        <p className="line-clamp-2 text-body-sm text-fg-secondary">{resource.description}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {isRemoved ? <Pill tone="neutral">{t('removedBadge')}</Pill> : null}
        {resource.isReported ? <Pill tone="neutral">{t('reportedBadge')}</Pill> : null}
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <UploaderLine resource={resource} />
        <p className="text-caption text-fg-tertiary">
          {[
            formatSize(resource.sizeBytes),
            t('meta.added', { date: addedDate(resource.createdAt) }),
            t('meta.downloads', { count: resource.downloadCount }),
          ].join(' · ')}
        </p>
        <div className="relative z-10 flex flex-wrap gap-2">
          {isRemoved ? null : (
            <Button
              variant="secondary"
              size="md"
              isLoading={isDownloading}
              loadingLabel={t('downloading')}
              onClick={() => onDownload(resource)}
              aria-label={t('downloadLabel', { title: resource.title })}
              className="h-11 md:h-9"
            >
              <ShellIcon name="download" size={16} />
              {t('download')}
            </Button>
          )}
          {actions}
        </div>
      </div>
    </article>
  );
}
