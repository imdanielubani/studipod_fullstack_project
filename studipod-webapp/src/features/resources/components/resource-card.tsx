'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Pill } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';

import type { Resource } from '../api';
import { formatSize } from '../lib/resource-files';
import {
  addedDate,
  CARD,
  FileTypeTile,
  initialsOf,
  OVERLINE,
  resourceHref,
  useScopeLabel,
} from './resource-bits';

const CHIP =
  'inline-flex max-w-full items-center rounded-full bg-neutral-bg px-2 py-0.5 text-caption font-medium text-fg-secondary';

/**
 * One resource in the library or My uploads: the type tile, who added it (StudiPod team or
 * a candidate, by name), the title (opens its page), what it's about, the exam and subject,
 * size, date and downloads, and Download. Removed ones (only in My uploads) say so and
 * can't be downloaded.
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
  const uploader = resource.uploader;
  return (
    <article
      className={cn(
        CARD,
        'group relative flex w-full min-w-0 flex-col gap-3 p-4 transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong md:p-5',
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <FileTypeTile kind={resource.kind} size="sm" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className={OVERLINE}>
            {t(uploader ? 'kindLine.community' : 'kindLine.studipod')}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-caption text-fg-secondary">
            {uploader ? (
              <Avatar
                initials={initialsOf(uploader.fullName)}
                photoUrl={uploader.photoUrl}
                size={24}
                className="size-4 text-[8px]"
              />
            ) : null}
            <span className="truncate">{uploader ? uploader.fullName : t('studipodTeam')}</span>
          </span>
        </div>
      </div>
      <h3 className="text-body-md font-medium break-words text-fg">
        <Link
          href={resourceHref(resource.id)}
          className="rounded-sm after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:shadow-focus"
        >
          {resource.title}
        </Link>
      </h3>
      {resource.description ? (
        <p className="line-clamp-2 text-body-sm break-words text-fg-secondary">
          {resource.description}
        </p>
      ) : null}
      <ul aria-label={t('tagsLabel')} className="flex flex-wrap gap-1">
        <li className={CHIP}>
          <span className="truncate">{scopeLabel(resource)}</span>
        </li>
        {resource.topic ? (
          <li className={CHIP}>
            <span className="truncate">{resource.topic}</span>
          </li>
        ) : null}
      </ul>
      {isRemoved || resource.isReported ? (
        <div className="flex flex-wrap gap-2">
          {isRemoved ? <Pill tone="neutral">{t('removedBadge')}</Pill> : null}
          {resource.isReported ? <Pill tone="neutral">{t('reportedBadge')}</Pill> : null}
        </div>
      ) : null}
      <p className="text-caption text-fg-tertiary">
        {[
          formatSize(resource.sizeBytes),
          t('meta.added', { date: addedDate(resource.createdAt) }),
          t('meta.downloads', { count: resource.downloadCount }),
        ].join(' · ')}
      </p>
      <div className="relative z-10 mt-auto flex flex-wrap gap-2">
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
    </article>
  );
}
