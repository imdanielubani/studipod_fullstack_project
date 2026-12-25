'use client';

import { ArrowLeft, History, RotateCcw, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LegalMarkdown } from '@/features/legal-management/components/legal-markdown';
import { cn } from '@/lib/utils';

import type { HelpVersion } from '../api/contract';
import { useHelpVersion, useHelpVersions } from '../api/queries';
import { formatDayTime } from '../lib/format';
import { LoadErrorState, Placeholder } from './help-ui';

const versionLine = (version: HelpVersion) =>
  `${formatDayTime(version.publishedAt)} by ${version.publishedBy ?? 'StudiPod'}`;

function VersionList({ articleId, onOpen }: { articleId: string; onOpen: (v: number) => void }) {
  const [page, setPage] = useState(1);
  const versions = useHelpVersions(articleId, page);
  const data = versions.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  if (versions.isError) {
    return (
      <LoadErrorState
        title="We couldn’t load the history"
        error={versions.error}
        onRetry={() => void versions.refetch()}
        isRetrying={versions.isFetching}
        placement="section"
      />
    );
  }
  if (data && data.total === 0) {
    return <p className="text-body-sm text-fg-secondary">Not published yet, so no versions.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2" aria-busy={versions.isFetching}>
        {data
          ? data.items.map((version) => (
              <li key={version.version}>
                <button
                  type="button"
                  onClick={() => onOpen(version.version)}
                  className="flex w-full flex-col gap-1.5 rounded-lg border border-line px-3.5 py-3 text-left transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-body-md font-semibold text-fg">
                      Version {version.version}
                    </span>
                    {version.isCurrent ? <Badge tone="success">Live now</Badge> : null}
                  </span>
                  <span className="text-body-sm text-fg">{version.title}</span>
                  <span className="text-body-sm text-fg-secondary">{versionLine(version)}</span>
                </button>
              </li>
            ))
          : [0, 1, 2].map((row) => (
              <li key={row} className="flex flex-col gap-2 rounded-lg border border-line p-3.5">
                <Placeholder className="h-4 w-28" />
                <Placeholder className="h-3 w-52" />
              </li>
            ))}
      </ul>
      {data && pages > 1 ? (
        <nav aria-label="History pages" className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            disabled={page <= 1 || versions.isFetching}
            onClick={() => setPage((current) => current - 1)}
          >
            Newer
          </Button>
          <span className="text-body-sm text-fg-secondary">
            Page {page} of {pages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= pages || versions.isFetching}
            onClick={() => setPage((current) => current + 1)}
          >
            Older
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

function VersionView({
  articleId,
  version,
  canRestore,
  hasUnsavedChanges,
  isRestoring,
  onBack,
  onRestore,
}: {
  articleId: string;
  version: number;
  canRestore: boolean;
  hasUnsavedChanges: boolean;
  isRestoring: boolean;
  onBack: () => void;
  onRestore: (version: number) => void;
}) {
  const found = useHelpVersion(articleId, version);
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={onBack}
        className="flex w-fit items-center gap-1.5 rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden className="size-4" />
        All versions
      </button>
      {found.isError ? (
        <LoadErrorState
          title="We couldn’t load this version"
          error={found.error}
          onRetry={() => void found.refetch()}
          isRetrying={found.isFetching}
          placement="section"
        />
      ) : !found.data ? (
        <div className="flex flex-col gap-2" aria-busy>
          <Placeholder className="h-5 w-40" />
          <Placeholder className="h-3 w-full" />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <h3 className="text-h4 font-semibold text-fg">
              Version {found.data.version}: {found.data.title}
            </h3>
            <p className="text-body-sm text-fg-secondary">{versionLine(found.data)}</p>
            <p className="text-body-sm text-fg">{found.data.summary}</p>
          </div>
          {canRestore ? (
            isConfirming ? (
              <Alert tone="warning" title={`Restore version ${found.data.version}?`}>
                <span className="flex flex-col gap-3">
                  <span>
                    It replaces the draft
                    {hasUnsavedChanges ? ', and your unsaved changes will be lost' : ''}. Candidates
                    keep reading the live text until you publish.
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setIsConfirming(false)}>
                      Cancel
                    </Button>
                    <Button
                      onClick={() => onRestore(found.data.version)}
                      isLoading={isRestoring}
                      loadingLabel="Restoring…"
                    >
                      Restore into the draft
                    </Button>
                  </span>
                </span>
              </Alert>
            ) : (
              <Button variant="secondary" className="w-fit" onClick={() => setIsConfirming(true)}>
                <RotateCcw aria-hidden className="size-4" />
                Restore into the draft
              </Button>
            )
          ) : null}
          <div className="rounded-lg border border-line p-4">
            <LegalMarkdown source={found.data.body} />
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Every published version of an article, newest first: a sheet on the right on tablets and
 * desktops, a bottom sheet on phones. A version can be read and copied back into the draft.
 */
export function HelpHistoryDrawer({
  articleId,
  title,
  canRestore,
  hasUnsavedChanges,
  isRestoring,
  onRestore,
  onClose,
}: {
  articleId: string;
  title: string;
  canRestore: boolean;
  hasUnsavedChanges: boolean;
  isRestoring: boolean;
  onRestore: (version: number) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [opened, setOpened] = useState<number | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    headingRef.current?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        'fixed m-0 flex max-h-none max-w-none flex-col bg-surface p-0 shadow-elevation-xl backdrop:bg-overlay',
        'inset-x-0 top-auto bottom-0 h-auto max-h-[88dvh] w-full rounded-t-xl',
        'md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:max-h-dvh md:w-[520px] md:rounded-none md:rounded-l-xl',
        'open:animate-in open:ease-ui-out open:animation-duration-200 open:slide-in-from-bottom-8 md:open:slide-in-from-right-8',
      )}
    >
      <span
        aria-hidden
        className="mx-auto mt-2 block h-1 w-9 rounded-full bg-line-strong md:hidden"
      />
      <header className="flex items-start gap-3 border-b border-line px-5 pt-4 pb-4 md:pt-6">
        <History aria-hidden className="mt-0.5 size-5 shrink-0 text-fg-secondary" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2
            ref={headingRef}
            id={titleId}
            tabIndex={-1}
            className="text-h4 font-semibold text-fg outline-none"
          >
            Version history
          </h2>
          <p className="text-body-sm text-fg-secondary">{title}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid size-9 shrink-0 place-items-center rounded-md text-fg-secondary transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {opened === null ? (
          <VersionList articleId={articleId} onOpen={setOpened} />
        ) : (
          <VersionView
            key={opened}
            articleId={articleId}
            version={opened}
            canRestore={canRestore}
            hasUnsavedChanges={hasUnsavedChanges}
            isRestoring={isRestoring}
            onBack={() => setOpened(null)}
            onRestore={onRestore}
          />
        )}
      </div>
    </dialog>
  );
}
