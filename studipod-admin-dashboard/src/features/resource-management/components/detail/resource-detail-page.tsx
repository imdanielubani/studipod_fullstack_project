'use client';

import { Download, EyeOff, PencilLine, RotateCcw, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { isApiError } from '@/services/http/api-error';

import { RESOURCE_ERROR_CODES, type ResourceDetail, type ResourceReport } from '../../api/contract';
import { useDownloadResource, useResource } from '../../api/queries';
import { KIND_LABELS, formatCount, formatDateTime, formatDay, scopeLabel } from '../../lib/format';
import { useResourcePermissions } from '../../lib/permissions';
import { EditResourceDialog, RemoveRestoreDialog, ResolveReportDialog } from '../resource-dialogs';
import {
  LoadErrorState,
  NoResourcesAccess,
  RESOURCES_CRUMB,
  ResourceStatusBadge,
  STATE_BOX,
} from '../resources-ui';
import { DownloadersCard, OverviewCard, ReportsCard, UploaderCard } from './detail-cards';

type Dialog =
  { kind: 'remove' | 'restore' | 'edit' } | { kind: 'resolve'; report: ResourceReport } | null;

/** No border on the brand header; the phone copy in the page keeps it. */
const HEADER_BUTTON = 'lg:border-transparent';
const BACK = { href: RESOURCES_CRUMB.href, label: RESOURCES_CRUMB.label };

const isNotFound = (error: unknown) =>
  isApiError(error) && (error.status === 404 || error.code === RESOURCE_ERROR_CODES.notFound);

/**
 * Resource library › one resource: the file, downloads and who downloaded it, who added it
 * and reports. Anyone with resources.view can download it; resources.manage can edit,
 * remove or restore it (with a reason) and resolve reports (with a note).
 */
export function ResourceDetailPage({ id }: { id: string }) {
  const { canView, canManage } = useResourcePermissions();
  const query = useResource(id, canView);
  const download = useDownloadResource();
  const resource = query.data;
  const [dialog, setDialog] = useState<Dialog>(null);
  const title = resource?.title ?? 'Resource';

  const actions = resource ? (
    <>
      <Button
        variant="secondary"
        className={HEADER_BUTTON}
        isLoading={download.isPending}
        loadingLabel="Preparing…"
        onClick={() => download.mutate(resource.id, { onError: notifyRequestFailure })}
      >
        <Download aria-hidden className="size-4" />
        Download
      </Button>
      {canManage ? (
        <>
          <Button
            variant="secondary"
            className={HEADER_BUTTON}
            onClick={() => setDialog({ kind: 'edit' })}
          >
            <PencilLine aria-hidden className="size-4" />
            Edit
          </Button>
          {resource.status === 'live' ? (
            <Button variant="danger" onClick={() => setDialog({ kind: 'remove' })}>
              <EyeOff aria-hidden className="size-4" />
              Remove
            </Button>
          ) : (
            <Button
              variant="secondary"
              className={HEADER_BUTTON}
              onClick={() => setDialog({ kind: 'restore' })}
            >
              <RotateCcw aria-hidden className="size-4" />
              Restore
            </Button>
          )}
        </>
      ) : null}
    </>
  ) : null;

  return (
    <>
      <PageHeader
        title={title}
        badge={
          resource ? (
            <ResourceStatusBadge status={resource.status} className="max-md:hidden" />
          ) : undefined
        }
        description={
          resource
            ? `${KIND_LABELS[resource.kind]} · ${scopeLabel(resource)}`
            : query.isPending && canView
              ? 'Loading the resource…'
              : undefined
        }
        breadcrumb={[RESOURCES_CRUMB, { label: title }]}
        back={BACK}
        stats={
          resource
            ? [
                { label: 'Downloads', value: formatCount(resource.downloadCount) },
                { label: 'Unique candidates', value: formatCount(resource.uniqueDownloaders) },
                { label: 'Open reports', value: formatCount(resource.openReports) },
                { label: 'Added', value: formatDay(resource.createdAt) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
        actions={actions}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoResourcesAccess />
        ) : query.isPending ? (
          <DetailSkeleton />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={SearchX}
                title="We couldn’t find this resource"
                description="The link may be wrong. Removed resources still open from the Removed tab."
                actions={
                  <Link href="/resources" className={buttonVariants({ variant: 'secondary' })}>
                    Back to the Resource library
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this resource"
              error={query.error}
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          )
        ) : (
          <ResourceBody
            resource={query.data}
            canManage={canManage}
            phoneActions={actions}
            onResolve={(report) => setDialog({ kind: 'resolve', report })}
          />
        )}
      </PageContent>

      {resource && dialog?.kind === 'edit' ? (
        <EditResourceDialog resource={resource} onClose={() => setDialog(null)} />
      ) : null}
      {resource && (dialog?.kind === 'remove' || dialog?.kind === 'restore') ? (
        <RemoveRestoreDialog
          action={dialog.kind}
          resource={resource}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {resource && dialog?.kind === 'resolve' ? (
        <ResolveReportDialog
          resource={resource}
          report={dialog.report}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}

function StatusNotice({ resource, canManage }: { resource: ResourceDetail; canManage: boolean }) {
  if (resource.status === 'removed' && resource.removal) {
    const by = resource.removal.removedBy ? ` by ${resource.removal.removedBy.fullName}` : '';
    return (
      <Alert tone="warning" title={`Removed${by} on ${formatDateTime(resource.removal.removedAt)}`}>
        {resource.removal.reason} Candidates can’t see or download it until it’s restored.
      </Alert>
    );
  }
  if (!canManage) {
    return (
      <Alert tone="info" title="You can view this resource">
        Editing, removing, restoring and resolving reports need the resources.manage permission.
      </Alert>
    );
  }
  return null;
}

function ResourceBody({
  resource,
  canManage,
  phoneActions,
  onResolve,
}: {
  resource: ResourceDetail;
  canManage: boolean;
  phoneActions: ReactNode;
  onResolve: (report: ResourceReport) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      {phoneActions ? (
        <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{phoneActions}</div>
      ) : null}
      <StatusNotice resource={resource} canManage={canManage} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <OverviewCard resource={resource} index={0} />
          <DownloadersCard resource={resource} index={1} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <UploaderCard resource={resource} index={1} />
          <ReportsCard resource={resource} index={2} canManage={canManage} onResolve={onResolve} />
        </div>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the resource…
      </p>
      {[0, 1].map((column) => (
        <div key={column} className="flex flex-col gap-5">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
            >
              <Skeleton className="h-5 w-40" />
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-4 w-full" />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
