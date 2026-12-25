'use client';

import { EyeOff, FileSearch, History, Send } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { useUnsavedChangesWarning } from '@/features/email-settings/lib/hooks';
import {
  SegmentedTabs,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { ConfirmDialog } from '@/features/examination-management/components/shared/dialogs';
import { LegalMarkdown } from '@/features/legal-management/components/legal-markdown';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { HELP_LIMITS, type HelpArticleDetail } from '../api/contract';
import {
  useHelpArticle,
  usePublishArticle,
  useRestoreHelpVersion,
  useSaveHelpDraft,
  useUnpublishArticle,
} from '../api/queries';
import { isDraftChanged } from '../lib/errors';
import { bytesOf, editedLine, formatDay } from '../lib/format';
import { useHelpPermissions } from '../lib/permissions';
import { ArticleFeedback } from './article-feedback';
import { ArticleSettings } from './article-settings';
import { HelpHistoryDrawer } from './help-history-drawer';
import {
  enter,
  HELP_CRUMB,
  HELP_HREF,
  LeaveDialog,
  LoadErrorState,
  NoHelpAccess,
  notifyHelpFailure,
  Placeholder,
  STATE_BOX,
  StatusBadge,
  SUPPORT_CRUMB,
} from './help-ui';
import { MarkdownField } from './markdown-field';

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[SUPPORT_CRUMB, HELP_CRUMB, { label: title }]}
        back={{ href: HELP_CRUMB.href, label: 'Help centre' }}
      />
      <PageContent>{children}</PageContent>
    </>
  );
}

function EditorPlaceholder() {
  return (
    <div className="grid gap-5 lg:grid-cols-2" aria-busy>
      <span className="sr-only">Loading the article…</span>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <Placeholder className="h-10 w-full" />
        <Placeholder className="h-80 w-full" />
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 max-lg:hidden">
        <Placeholder className="h-6 w-1/2" />
        <Placeholder className="h-3 w-full" />
      </div>
    </div>
  );
}

/** Support › Help centre › an article: edit the draft, preview it, publish or unpublish. */
export function ArticleEditorPage({ articleId }: { articleId: string }) {
  const { canView } = useHelpPermissions();
  const article = useHelpArticle(articleId);

  if (!canView) {
    return (
      <Frame title="Help article">
        <NoHelpAccess />
      </Frame>
    );
  }
  if (article.isPending) {
    return (
      <Frame title="Help article">
        <EditorPlaceholder />
      </Frame>
    );
  }
  if (article.isError) {
    const isMissing = isApiError(article.error) && article.error.status === 404;
    return (
      <Frame title={isMissing ? 'Article not found' : 'Help article'}>
        {isMissing ? (
          <div className={STATE_BOX}>
            <EmptyState
              icon={FileSearch}
              title="We couldn’t find this article"
              description="It may have been deleted. Go back to the Help centre and choose it again."
              actions={
                <Link href={HELP_HREF} className={buttonVariants({ variant: 'secondary' })}>
                  Back to Help centre
                </Link>
              }
            />
          </div>
        ) : (
          <LoadErrorState
            title="We couldn’t load this article"
            error={article.error}
            onRetry={() => void article.refetch()}
            isRetrying={article.isFetching}
          />
        )}
      </Frame>
    );
  }
  // A fresh editor after each save or restore, so the draft starts from what is saved.
  return (
    <Editor
      key={`${article.data.id}:${article.data.draft.revision}`}
      detail={article.data}
      onReload={() => void article.refetch()}
    />
  );
}

type EditorView = 'edit' | 'preview';

function liveLine(detail: HelpArticleDetail): string {
  const live = detail.published;
  if (!live) return 'Not published: candidates can’t read it.';
  const by = live.publishedBy ? ` by ${live.publishedBy}` : '';
  return `Candidates read version ${live.version}, published ${formatDay(live.publishedAt)}${by}.`;
}

function Editor({ detail, onReload }: { detail: HelpArticleDetail; onReload: () => void }) {
  const router = useRouter();
  const { canManage } = useHelpPermissions();
  const [title, setTitle] = useState(detail.draft.title);
  const [summary, setSummary] = useState(detail.draft.summary);
  const [body, setBody] = useState(detail.draft.body);
  const [view, setView] = useState<EditorView>('edit');
  const [showErrors, setShowErrors] = useState(false);
  const [isConflict, setIsConflict] = useState(false);
  const [isUnpublishing, setIsUnpublishing] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [leaveTo, setLeaveTo] = useState<Route | null>(null);
  const save = useSaveHelpDraft();
  const publish = usePublishArticle();
  const unpublish = useUnpublishArticle();
  const restore = useRestoreHelpVersion();

  const hasChanges =
    title !== detail.draft.title || summary !== detail.draft.summary || body !== detail.draft.body;
  useUnsavedChangesWarning(hasChanges);
  const bytes = bytesOf(body);
  const titleError = title.trim() ? null : 'Enter a title.';
  const bodyError =
    bytes > detail.maxBodyBytes ? 'The text is longer than 100 KB. Shorten it to save.' : null;
  const canPublish = !hasChanges && detail.status !== 'published' && !isConflict;

  const onProblem = (failed: string) => (error: unknown) => {
    if (isDraftChanged(error)) setIsConflict(true);
    notifyHelpFailure(failed, error);
  };

  const handleSave = () => {
    if (titleError || bodyError) {
      setShowErrors(true);
      return;
    }
    save.mutate(
      {
        id: detail.id,
        input: {
          title: title.trim(),
          summary: summary.trim(),
          body,
          revision: detail.draft.revision,
        },
      },
      {
        onSuccess: () =>
          notify.success({
            title: 'Draft saved',
            description: detail.published
              ? 'Candidates keep reading the live text until you publish.'
              : 'Publish it when it’s ready.',
          }),
        onError: onProblem('We couldn’t save the draft'),
      },
    );
  };

  const handlePublish = () =>
    publish.mutate(
      { id: detail.id, revision: detail.draft.revision },
      {
        onSuccess: (published) =>
          notify.success({
            title: 'Published',
            description: `Candidates now read version ${published.publishedVersion ?? ''}.`.trim(),
          }),
        onError: onProblem('We couldn’t publish the article'),
      },
    );

  const handleUnpublish = () =>
    unpublish.mutate(detail.id, {
      onSuccess: () => {
        setIsUnpublishing(false);
        notify.success({
          title: 'Unpublished',
          description: 'Candidates no longer see it. The draft and history are kept.',
        });
      },
      onError: (error) => {
        setIsUnpublishing(false);
        onProblem('We couldn’t unpublish the article')(error);
      },
    });

  const handleRestore = (version: number) =>
    restore.mutate(
      { id: detail.id, version, revision: detail.draft.revision },
      {
        onSuccess: () => {
          setIsHistoryOpen(false);
          notify.success({
            title: `Version ${version} is in the draft`,
            description: 'Check it, then publish to make it live.',
          });
        },
        onError: (error) => {
          setIsHistoryOpen(false);
          onProblem('We couldn’t restore it')(error);
        },
      },
    );

  const leave = (href: Route) => (hasChanges ? setLeaveTo(href) : router.push(href));
  const footerLine = hasChanges
    ? 'You have unsaved changes.'
    : detail.status === 'published'
      ? 'Candidates read this text now.'
      : 'Draft saved. Publish it when it’s ready.';

  return (
    <>
      <PageHeader
        title={detail.draft.title}
        description={liveLine(detail)}
        badge={<StatusBadge status={detail.status} />}
        breadcrumb={[SUPPORT_CRUMB, HELP_CRUMB, { label: detail.draft.title }]}
        back={{ href: HELP_CRUMB.href, label: 'Help centre' }}
        actions={
          <Button variant="secondary" onClick={() => setIsHistoryOpen(true)}>
            <History aria-hidden className="size-4" />
            Version history
          </Button>
        }
      />
      <PageContent>
        {isConflict ? (
          <Alert tone="warning" title="Someone else saved this draft" className="mb-4">
            <span className="flex flex-col gap-3">
              <span>Load the latest draft to carry on. Your changes here will be replaced.</span>
              <Button variant="secondary" className="w-fit" onClick={onReload}>
                Load the latest draft
              </Button>
            </span>
          </Alert>
        ) : null}
        {!canManage ? (
          <Alert tone="info" title="You can look but not change" className="mb-4">
            Editing and publishing need the help.manage permission.
          </Alert>
        ) : null}
        <div className="mb-4 lg:hidden">
          <SegmentedTabs
            label="Edit or preview"
            tabs={[
              { key: 'edit', label: 'Edit' },
              { key: 'preview', label: 'Preview' },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className={cn('flex flex-col gap-5', view === 'preview' && 'max-lg:hidden')}>
            <section
              aria-label="Draft"
              style={enter(0).style}
              className={cn(
                'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:p-6',
                enter(0).className,
              )}
            >
              <div className="flex flex-col gap-0.5">
                <h2 className="text-h4 font-semibold text-fg">Draft</h2>
                <p className="text-body-sm text-fg-secondary">
                  {editedLine(detail)}
                  {detail.draft.restoredFrom !== null
                    ? `. Restored from version ${detail.draft.restoredFrom}`
                    : ''}
                  .
                </p>
              </div>
              <TextField
                label="Title"
                value={title}
                maxLength={HELP_LIMITS.articleTitleMax}
                readOnly={!canManage}
                error={showErrors ? titleError : undefined}
                onChange={(event) => setTitle(event.target.value)}
              />
              <TextAreaField
                label="Summary"
                helper="One line shown under the title in lists and search."
                value={summary}
                rows={2}
                maxLength={HELP_LIMITS.summaryMax}
                readOnly={!canManage}
                onChange={(event) => setSummary(event.target.value)}
              />
              <MarkdownField
                value={body}
                onChange={setBody}
                bytes={bytes}
                maxBytes={detail.maxBodyBytes}
                error={showErrors ? bodyError : null}
                readOnly={!canManage}
              />
            </section>
            <ArticleSettings detail={detail} canManage={canManage} />
            <ArticleFeedback articleId={detail.id} />
          </div>
          <section
            aria-label="Preview"
            style={enter(1).style}
            className={cn(
              'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:p-6 lg:sticky lg:top-6',
              enter(1).className,
              view === 'edit' && 'max-lg:hidden',
            )}
          >
            <div className="flex flex-col gap-1 border-b border-line pb-4">
              <p className="text-overline font-semibold text-fg-tertiary uppercase">
                Preview, as candidates will see it
              </p>
              <p className="text-body-sm font-medium text-link">{detail.topic.title}</p>
              <h2 className="text-h3 font-semibold text-fg">{title.trim() || 'Untitled'}</h2>
              {summary.trim() ? (
                <p className="text-body-sm text-fg-secondary">{summary.trim()}</p>
              ) : null}
            </div>
            {body.trim() ? (
              <LegalMarkdown source={body} />
            ) : (
              <p className="text-body-sm text-fg-secondary">No text yet.</p>
            )}
          </section>
        </div>

        {canManage ? (
          <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
            <p className="mr-auto text-body-sm text-fg-secondary" aria-live="polite">
              {footerLine}
            </p>
            {detail.published ? (
              <Button
                variant="secondary"
                disabled={unpublish.isPending}
                onClick={() => setIsUnpublishing(true)}
              >
                <EyeOff aria-hidden className="size-4" />
                Unpublish
              </Button>
            ) : null}
            <Button
              variant="secondary"
              disabled={!hasChanges || save.isPending}
              onClick={() => {
                setTitle(detail.draft.title);
                setSummary(detail.draft.summary);
                setBody(detail.draft.body);
                setShowErrors(false);
              }}
            >
              Discard changes
            </Button>
            <Button
              variant="secondary"
              onClick={handleSave}
              disabled={!hasChanges || isConflict}
              isLoading={save.isPending}
              loadingLabel="Saving…"
            >
              Save draft
            </Button>
            <Button
              onClick={handlePublish}
              disabled={!canPublish}
              isLoading={publish.isPending}
              loadingLabel="Publishing…"
            >
              <Send aria-hidden className="size-4" />
              Publish
            </Button>
          </div>
        ) : null}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => leave(HELP_HREF)}
            className="text-body-sm font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            Back to Help centre
          </button>
        </div>
      </PageContent>

      <ConfirmDialog
        open={isUnpublishing}
        onClose={() => setIsUnpublishing(false)}
        onConfirm={handleUnpublish}
        isPending={unpublish.isPending}
        icon={EyeOff}
        title="Unpublish this article?"
        description="Candidates stop seeing it straight away, and links to it stop working. The draft and history stay, so you can publish it again."
        confirmLabel="Unpublish"
        pendingLabel="Unpublishing…"
      />
      {isHistoryOpen ? (
        <HelpHistoryDrawer
          articleId={detail.id}
          title={detail.draft.title}
          canRestore={canManage && !isConflict}
          hasUnsavedChanges={hasChanges}
          isRestoring={restore.isPending}
          onRestore={handleRestore}
          onClose={() => setIsHistoryOpen(false)}
        />
      ) : null}
      <LeaveDialog
        open={leaveTo !== null}
        onStay={() => setLeaveTo(null)}
        onLeave={() => {
          if (leaveTo) router.push(leaveTo);
        }}
      />
    </>
  );
}
