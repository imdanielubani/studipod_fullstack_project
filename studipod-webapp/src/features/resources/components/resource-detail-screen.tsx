'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { PageIntro } from '@/components/layout/page-intro';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { ConfirmDialog, type Confirmation } from '@/features/groups/components/confirm-dialog';
import { Pill } from '@/features/matching/components/partner-bits';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import type { Resource } from '../api';
import { useDeleteResource, useResource } from '../hooks/use-resources';
import { formatSize, resourceProblemOf } from '../lib/resource-files';
import { EditResourceDialog } from './edit-resource-dialog';
import {
  addedDate,
  CARD,
  FileTypeTile,
  ResourcesError,
  ResourcesLoading,
  ResourcesStateCard,
  UploaderLine,
  useResourceToasts,
  useScopeLabel,
} from './resource-bits';
import { useReportResourceFlow } from './report-resource-dialog';
import { useDownloadFlow } from './use-download-flow';

/**
 * A resource's page: what it is and who it's for, who added it, the file's size and type,
 * the date and downloads, and Download. Others can report it; the person who added it can
 * edit or delete it.
 */
export function ResourceDetailScreen({
  resourceId,
  navigate,
}: {
  resourceId: string;
  /** For tests: where Download sends the browser. */
  navigate?: (url: string) => void;
}) {
  const t = useTranslations('Resources');
  const query = useResource(resourceId);
  usePhonePageHeader({
    title: query.data?.title ?? t('detailMetaTitle'),
    backHref: SHELL_ROUTES.resources,
    hasTabBar: false,
  });

  if (query.isError) {
    if (resourceProblemOf(query.error) === 'notFound') {
      return (
        <ResourcesStateCard
          icon="folder"
          title={t('states.notFoundTitle')}
          body={t('states.notFoundBody')}
        >
          <Link
            href={SHELL_ROUTES.resources}
            className={cn(buttonVariants({ size: 'md' }), 'h-12 md:h-10')}
          >
            {t('states.backToLibrary')}
          </Link>
        </ResourcesStateCard>
      );
    }
    return (
      <ResourcesError
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
        reference={
          isApiError(query.error) ? query.error.requestId?.slice(0, 8).toUpperCase() : undefined
        }
      />
    );
  }
  if (!query.data) return <ResourcesLoading count={1} />;
  return <ResourceDetail resource={query.data} {...(navigate ? { navigate } : {})} />;
}

function ResourceDetail({
  resource,
  navigate,
}: {
  resource: Resource;
  navigate?: (url: string) => void;
}) {
  const t = useTranslations('Resources');
  const router = useRouter();
  const toasts = useResourceToasts();
  const scopeLabel = useScopeLabel();
  const download = useDownloadFlow(navigate);
  const report = useReportResourceFlow();
  const remove = useDeleteResource();
  const [isEditing, setIsEditing] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const isRemoved = resource.status === 'removed';

  const askDelete = () =>
    setConfirmation({
      title: t('confirmDelete.title'),
      body: t('confirmDelete.body', { title: resource.title }),
      action: t('confirmDelete.action'),
      isDanger: true,
      icon: 'trash',
      onConfirm: () =>
        remove.mutate(resource.id, {
          onSuccess: () => {
            setConfirmation(null);
            toasts.success(
              'deleted',
              t('toasts.deletedTitle'),
              t('toasts.deletedBody', { title: resource.title }),
            );
            router.push(SHELL_ROUTES.resources);
          },
          onError: (error) => {
            setConfirmation(null);
            toasts.failed('deleted', error);
          },
        }),
    });

  const actions = (
    <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
      {isRemoved ? null : (
        <Button
          size="md"
          isLoading={download.pendingId === resource.id}
          loadingLabel={t('downloading')}
          onClick={() => download.start(resource)}
          className="h-12 md:h-10"
        >
          <ShellIcon name="download" size={18} />
          {t('download')}
        </Button>
      )}
      {resource.isMine ? (
        <>
          <Button
            variant="secondary"
            size="md"
            onClick={() => setIsEditing(true)}
            className="h-12 md:h-10"
          >
            <ShellIcon name="pencil" size={16} />
            {t('detail.edit')}
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={askDelete}
            className="h-12 text-danger-fg md:h-10"
          >
            <ShellIcon name="trash" size={16} />
            {t('detail.delete')}
          </Button>
        </>
      ) : resource.isReported ? (
        <Button variant="secondary" size="md" disabled className="h-12 md:h-10">
          <ShellIcon name="flag" size={16} />
          {t('detail.reported')}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="md"
          onClick={() => report.open({ id: resource.id, title: resource.title })}
          className="h-12 md:h-10"
        >
          <ShellIcon name="flag" size={16} />
          {t('detail.report')}
        </Button>
      )}
    </div>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 pb-8 md:gap-6">
      <PageIntro
        title={resource.title}
        description={scopeLabel(resource)}
        eyebrow={
          <Link
            href={SHELL_ROUTES.resources}
            className="inline-flex items-center gap-1 rounded-sm text-body-sm font-medium text-link focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="chev-left" size={16} />
            {t('detail.back')}
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section className={cn(CARD, 'flex flex-col gap-4 p-4 md:p-6')}>
          <div className="flex items-start gap-4">
            <FileTypeTile kind={resource.kind} size="lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <h2 className="text-h3 font-semibold break-words text-fg md:hidden">
                {resource.title}
              </h2>
              <p className="text-body-sm text-link">{scopeLabel(resource)}</p>
              <div className="flex flex-wrap gap-2">
                {isRemoved ? <Pill tone="neutral">{t('removedBadge')}</Pill> : null}
                {resource.isReported ? <Pill tone="neutral">{t('reportedBadge')}</Pill> : null}
                {resource.editedAt ? <Pill tone="neutral">{t('meta.edited')}</Pill> : null}
              </div>
            </div>
          </div>
          {isRemoved ? <p className="text-body-sm text-fg-secondary">{t('removedBody')}</p> : null}
          <div className="flex flex-col gap-2">
            <h3 className="text-body-md font-semibold text-fg">{t('detail.about')}</h3>
            <p className="text-body-md break-words whitespace-pre-line text-fg-secondary">
              {resource.description || t('detail.noDescription')}
            </p>
          </div>
          {actions}
        </section>
        <aside
          className={cn(CARD, 'flex flex-col gap-1 p-4 md:p-5')}
          aria-label={t('detail.fileDetails')}
        >
          <dl className="flex flex-col divide-y divide-line">
            <Fact label={t('detail.addedBy')}>
              <UploaderLine resource={resource} size={32} />
            </Fact>
            <Fact label={t('detail.forLabel')}>{scopeLabel(resource)}</Fact>
            {resource.topic ? <Fact label={t('detail.subject')}>{resource.topic}</Fact> : null}
            <Fact label={t('detail.typeLabel')}>
              {`${t(`kinds.${resource.kind}`)} (.${resource.fileType})`}
            </Fact>
            <Fact label={t('detail.sizeLabel')}>{formatSize(resource.sizeBytes)}</Fact>
            <Fact label={t('detail.addedOn')}>{addedDate(resource.createdAt)}</Fact>
            <Fact label={t('detail.downloadsLabel')}>
              <span aria-live="polite">
                {t('meta.downloads', { count: resource.downloadCount })}
              </span>
            </Fact>
          </dl>
        </aside>
      </div>
      {report.dialog}
      <EditResourceDialog
        resource={isEditing ? resource : null}
        onClose={() => setIsEditing(false)}
      />
      <ConfirmDialog
        confirmation={confirmation}
        isBusy={remove.isPending}
        onCancel={() => setConfirmation(null)}
      />
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-body-sm text-fg-tertiary">{label}</dt>
      <dd className="min-w-0 text-right text-body-sm font-medium break-words text-fg">
        {children}
      </dd>
    </div>
  );
}
