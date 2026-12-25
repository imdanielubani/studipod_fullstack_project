'use client';

import {
  Bold,
  FileSearch,
  Heading2,
  History,
  Italic,
  Link2,
  List,
  Send,
  type LucideIcon,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { useUnsavedChangesWarning } from '@/features/email-settings/lib/hooks';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { LEGAL_LIMITS, type LegalDetail } from '../api/contract';
import { useLegalDocument, useRestoreLegalVersion, useSaveLegalDraft } from '../api/queries';
import { isDraftChanged, legalProblem } from '../lib/errors';
import { bytesOf, editedLine, formatDay, sizeLine } from '../lib/format';
import { useLegalPermissions } from '../lib/permissions';
import { applyToolbar, type ToolbarAction } from '../lib/toolbar';
import { HistoryDrawer } from './history-drawer';
import { LegalMarkdown } from './legal-markdown';
import {
  ADMIN_SECURITY_CRUMB,
  enter,
  LeaveDialog,
  LEGAL_CRUMB,
  LoadErrorState,
  NoLegalAccess,
  Placeholder,
  STATE_BOX,
  StatusBadge,
} from './legal-ui';
import { PublishDialog } from './publish-dialog';

const TOOLS: ReadonlyArray<{
  action: ToolbarAction;
  label: string;
  icon: LucideIcon;
  keys?: string;
}> = [
  { action: 'heading', label: 'Heading', icon: Heading2 },
  { action: 'bold', label: 'Bold', icon: Bold, keys: 'Ctrl+B' },
  { action: 'italic', label: 'Italic', icon: Italic, keys: 'Ctrl+I' },
  { action: 'list', label: 'Bulleted list', icon: List },
  { action: 'link', label: 'Link', icon: Link2, keys: 'Ctrl+K' },
];
const SHORTCUTS: Readonly<Record<string, ToolbarAction>> = { b: 'bold', i: 'italic', k: 'link' };

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[ADMIN_SECURITY_CRUMB, LEGAL_CRUMB, { label: title }]}
        back={{ href: LEGAL_CRUMB.href, label: 'Legal documents' }}
      />
      <PageContent>{children}</PageContent>
    </>
  );
}

function EditorPlaceholder() {
  return (
    <div className="grid gap-5 lg:grid-cols-2" aria-busy>
      <span className="sr-only">Loading the document…</span>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <Placeholder className="h-10 w-full" />
        <Placeholder className="h-80 w-full" />
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 max-lg:hidden">
        <Placeholder className="h-6 w-1/2" />
        <Placeholder className="h-3 w-full" />
        <Placeholder className="h-3 w-4/5" />
      </div>
    </div>
  );
}

/** Admin & Security › Legal documents › one document: edit the draft, preview it, publish. */
export function LegalEditorPage({ documentKey }: { documentKey: string }) {
  const { canView } = useLegalPermissions();
  const document = useLegalDocument(documentKey);

  if (!canView) {
    return (
      <Frame title="Legal document">
        <NoLegalAccess />
      </Frame>
    );
  }
  if (document.isPending) {
    return (
      <Frame title="Legal document">
        <EditorPlaceholder />
      </Frame>
    );
  }
  if (document.isError) {
    const isMissing = isApiError(document.error) && document.error.status === 404;
    return (
      <Frame title={isMissing ? 'Document not found' : 'Legal document'}>
        {isMissing ? (
          <div className={STATE_BOX}>
            <EmptyState
              icon={FileSearch}
              title="We couldn’t find this document"
              description="Go back to Legal documents and choose it again."
              actions={
                <Link
                  href={LEGAL_CRUMB.href as Route}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  Back to Legal documents
                </Link>
              }
            />
          </div>
        ) : (
          <LoadErrorState
            title="We couldn’t load this document"
            error={document.error}
            onRetry={() => void document.refetch()}
            isRetrying={document.isFetching}
          />
        )}
      </Frame>
    );
  }
  // A fresh editor after each save or restore, so the draft starts from what is saved.
  return (
    <Editor
      key={`${document.data.key}:${document.data.draft.revision}`}
      detail={document.data}
      onReload={() => void document.refetch()}
    />
  );
}

type EditorView = 'edit' | 'preview';

function Editor({ detail, onReload }: { detail: LegalDetail; onReload: () => void }) {
  const router = useRouter();
  const { canManage } = useLegalPermissions();
  const bodyId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(detail.draft.title);
  const [body, setBody] = useState(detail.draft.body);
  const [view, setView] = useState<EditorView>('edit');
  const [showErrors, setShowErrors] = useState(false);
  const [isConflict, setIsConflict] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [leaveTo, setLeaveTo] = useState<Route | null>(null);
  const [status, setStatus] = useState('');
  const save = useSaveLegalDraft();
  const restore = useRestoreLegalVersion();

  const hasChanges = title !== detail.draft.title || body !== detail.draft.body;
  useUnsavedChangesWarning(hasChanges);
  const bytes = bytesOf(body);
  const titleError = !title.trim() ? 'Enter a title.' : null;
  const bodyError = !body.trim()
    ? 'Enter the text of the document.'
    : bytes > detail.maxBodyBytes
      ? 'The text is longer than 100 KB. Shorten it to save.'
      : null;
  const canPublish = !hasChanges && detail.status === 'draft' && !isConflict;

  const applyTool = (action: ToolbarAction) => {
    const area = textareaRef.current;
    const selection = area
      ? { start: area.selectionStart, end: area.selectionEnd }
      : { start: body.length, end: body.length };
    const edit = applyToolbar(action, body, selection);
    setBody(edit.value);
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(edit.selection.start, edit.selection.end);
    });
    setStatus(`${TOOLS.find((tool) => tool.action === action)?.label ?? 'Format'} added.`);
  };

  const handleShortcut = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const action = SHORTCUTS[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    applyTool(action);
  };

  const handleConflict = (error: unknown) => {
    if (isDraftChanged(error)) setIsConflict(true);
  };

  const handleSave = () => {
    if (titleError || bodyError) {
      setShowErrors(true);
      return;
    }
    save.mutate(
      { key: detail.key, input: { title: title.trim(), body, revision: detail.draft.revision } },
      {
        onSuccess: () =>
          notify.success({
            title: 'Draft saved',
            description: 'Candidates keep reading the live version until you publish.',
          }),
        onError: (error) => {
          const problem = legalProblem(error);
          if (!problem) return notifyRequestFailure(error);
          handleConflict(error);
          notify.warning({
            id: 'legal-problem',
            title: 'We couldn’t save the draft',
            description: problem,
          });
        },
      },
    );
  };

  const handleRestore = (version: number) => {
    restore.mutate(
      { key: detail.key, version, revision: detail.draft.revision },
      {
        onSuccess: () => {
          setIsHistoryOpen(false);
          notify.success({
            title: `Version ${version} is in the draft`,
            description: 'Check it, then publish to make it live.',
          });
        },
        onError: (error) => {
          const problem = legalProblem(error);
          if (!problem) return notifyRequestFailure(error);
          handleConflict(error);
          setIsHistoryOpen(false);
          notify.warning({
            id: 'legal-problem',
            title: 'We couldn’t restore it',
            description: problem,
          });
        },
      },
    );
  };

  const leave = (href: Route) => (hasChanges ? setLeaveTo(href) : router.push(href));
  const published = detail.published;

  return (
    <>
      <PageHeader
        title={detail.draft.title}
        description={
          published
            ? `Candidates read version ${published.version}, published ${formatDay(published.publishedAt)}${published.publishedBy ? ` by ${published.publishedBy}` : ''}.`
            : 'Not published yet: candidates can’t read it.'
        }
        badge={<StatusBadge row={detail} />}
        breadcrumb={[ADMIN_SECURITY_CRUMB, LEGAL_CRUMB, { label: detail.draft.title }]}
        back={{ href: LEGAL_CRUMB.href, label: 'Legal documents' }}
        actions={
          <Button variant="secondary" onClick={() => setIsHistoryOpen(true)}>
            <History aria-hidden className="size-4" />
            Version history
          </Button>
        }
      />
      <PageContent>
        <p aria-live="polite" className="sr-only">
          {status}
        </p>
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
            Editing and publishing need the legal.manage permission.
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
          <section
            aria-label="Draft"
            style={enter(0).style}
            className={cn(
              'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:p-6',
              enter(0).className,
              view === 'preview' && 'max-lg:hidden',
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
              maxLength={LEGAL_LIMITS.titleMax}
              readOnly={!canManage}
              error={showErrors ? titleError : undefined}
              onChange={(event) => setTitle(event.target.value)}
            />
            <div className="flex flex-col gap-2">
              <label htmlFor={bodyId} className="text-body-md font-medium text-fg">
                Text
              </label>
              {canManage ? (
                <div
                  role="toolbar"
                  aria-label="Formatting"
                  aria-controls={bodyId}
                  className="flex flex-wrap gap-1"
                >
                  {TOOLS.map((tool) => (
                    <button
                      key={tool.action}
                      type="button"
                      onClick={() => applyTool(tool.action)}
                      aria-label={tool.label}
                      title={tool.keys ? `${tool.label} (${tool.keys})` : tool.label}
                      className="grid size-9 place-items-center rounded-md border border-line text-fg-secondary transition-colors duration-150 ease-out hover:bg-subtle hover:text-fg focus-visible:shadow-focus focus-visible:outline-none active:bg-canvas"
                    >
                      <tool.icon aria-hidden className="size-4" />
                    </button>
                  ))}
                </div>
              ) : null}
              <textarea
                ref={textareaRef}
                id={bodyId}
                value={body}
                readOnly={!canManage}
                spellCheck
                onChange={(event) => setBody(event.target.value)}
                onKeyDown={handleShortcut}
                aria-invalid={showErrors && bodyError ? true : undefined}
                aria-describedby={`${bodyId}-help`}
                className={cn(
                  'min-h-[420px] w-full resize-y rounded-md border bg-surface px-3 py-2.5 font-mono text-body-sm leading-relaxed text-fg outline-none',
                  showErrors && bodyError
                    ? 'border-danger'
                    : 'border-line focus:border-focus focus:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
                )}
              />
              <p
                id={`${bodyId}-help`}
                className={cn(
                  'flex flex-wrap justify-between gap-2 text-caption',
                  showErrors && bodyError ? 'text-danger-fg' : 'text-fg-secondary',
                )}
              >
                <span>
                  {showErrors && bodyError
                    ? bodyError
                    : 'Markdown: ## for headings, ** for bold, _ for italic, - for lists.'}
                </span>
                <span className={cn(bytes > detail.maxBodyBytes && 'font-medium text-danger-fg')}>
                  {sizeLine(bytes, detail.maxBodyBytes)}
                </span>
              </p>
            </div>
          </section>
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
              <h2 className="text-h3 font-semibold text-fg">{title.trim() || 'Untitled'}</h2>
            </div>
            <LegalMarkdown source={body} />
          </section>
        </div>

        {canManage ? (
          <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
            <p className="mr-auto text-body-sm text-fg-secondary" aria-live="polite">
              {hasChanges
                ? 'You have unsaved changes.'
                : detail.status === 'draft'
                  ? 'Draft saved. Publish it when it’s ready.'
                  : 'Candidates read this text now.'}
            </p>
            <Button
              variant="secondary"
              disabled={!hasChanges || save.isPending}
              onClick={() => {
                setTitle(detail.draft.title);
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
            <Button onClick={() => setIsPublishing(true)} disabled={!canPublish}>
              <Send aria-hidden className="size-4" />
              Publish
            </Button>
          </div>
        ) : null}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => leave(LEGAL_CRUMB.href as Route)}
            className="text-body-sm font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            Back to Legal documents
          </button>
        </div>
      </PageContent>

      {isPublishing ? (
        <PublishDialog
          detail={detail}
          onClose={() => setIsPublishing(false)}
          onPublished={() => setIsPublishing(false)}
          onConflict={handleConflict}
        />
      ) : null}
      {isHistoryOpen ? (
        <HistoryDrawer
          detail={detail}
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
