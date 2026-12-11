'use client';

import { FileSearch, RotateCcw, Send } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import {
  SegmentedTabs,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  EMAIL_SETTINGS_ERROR_CODES as CODES,
  type TemplateDetail,
  type TemplateField,
  type TemplateProblem,
} from '../api/contract';
import {
  useEmailPreview,
  useEmailTemplate,
  useResetTemplate,
  useSaveTemplate,
  useSendTestEmail,
} from '../api/queries';
import {
  AUDIENCE_LABELS,
  editedLine,
  templateProblemMessage,
  templateProblemOf,
} from '../lib/format';
import { useDebouncedValue, useUnsavedChangesWarning } from '../lib/hooks';
import { useEmailPermissions } from '../lib/permissions';
import { insertPlaceholder, placeholdersIn } from '../lib/placeholders';
import { EmailPreview, enter, LeaveDialog, LoadErrorState, NoEmailAccess } from './email-ui';
import { EMAIL_TEMPLATES_CRUMB, SETTINGS_CRUMB } from './templates-page';

const PREVIEW_DELAY_MS = 400;

type Draft = Record<string, string>;

/** The first problem in the draft, checked the same way as the backend. */
export function checkDraft(detail: TemplateDetail, draft: Readonly<Draft>): TemplateProblem | null {
  const variables = new Set(detail.variables.map((variable) => variable.name));
  for (const field of detail.fields) {
    const value = draft[field.key] ?? '';
    if (field.required && !value.trim()) return { field: field.key, problem: 'REQUIRED' };
    if (value.length > field.maxLength) {
      return { field: field.key, problem: 'TOO_LONG', maxLength: field.maxLength };
    }
    const unknown = placeholdersIn(value).find((name) => !variables.has(name));
    if (unknown) return { field: field.key, problem: 'UNKNOWN_VARIABLE', variable: unknown };
  }
  return null;
}

const draftOf = (detail: TemplateDetail): Draft =>
  Object.fromEntries(detail.fields.map((field) => [field.key, field.value]));

/** Settings › Email templates › one email: edit the wording with a live preview. */
export function TemplateEditorPage({ templateKey }: { templateKey: string }) {
  const { canView } = useEmailPermissions();
  const template = useEmailTemplate(templateKey);

  if (!canView) {
    return (
      <Frame title="Email template">
        <NoEmailAccess />
      </Frame>
    );
  }
  if (template.isPending) {
    return (
      <Frame title="Email template">
        <EditorSkeleton />
      </Frame>
    );
  }
  if (template.isError) {
    const isMissing = isApiError(template.error) && template.error.status === 404;
    return (
      <Frame title={isMissing ? 'Email not found' : 'Email template'}>
        {isMissing ? (
          <div className="flex min-h-[360px] items-center justify-center rounded-xl border border-line bg-surface px-5 py-16">
            <EmptyState
              icon={FileSearch}
              title="We couldn’t find this email"
              description="It may have been renamed. Go back to the list and choose it again."
              actions={
                <Link
                  href={EMAIL_TEMPLATES_CRUMB.href as Route}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  Back to Email templates
                </Link>
              }
            />
          </div>
        ) : (
          <LoadErrorState
            title="We couldn’t load this email"
            error={template.error}
            onRetry={() => void template.refetch()}
            isRetrying={template.isFetching}
          />
        )}
      </Frame>
    );
  }
  // A fresh editor after each save or reset, so the draft starts from what is saved.
  return (
    <Editor
      key={`${template.data.key}:${template.data.updatedAt ?? 'default'}`}
      detail={template.data}
    />
  );
}

function Frame({
  title,
  description,
  badge,
  children,
}: {
  title: string;
  description?: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        badge={badge}
        breadcrumb={[SETTINGS_CRUMB, EMAIL_TEMPLATES_CRUMB, { label: title }]}
        back={{ href: EMAIL_TEMPLATES_CRUMB.href, label: 'Email templates' }}
      />
      <PageContent>{children}</PageContent>
    </>
  );
}

type EditorView = 'edit' | 'preview';

function Editor({ detail }: { detail: TemplateDetail }) {
  const router = useRouter();
  const { canManage } = useEmailPermissions();
  const saved = useMemo(() => draftOf(detail), [detail]);
  const [draft, setDraft] = useState<Draft>(saved);
  const [serverProblem, setServerProblem] = useState<TemplateProblem | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [view, setView] = useState<EditorView>('edit');
  const [confirmReset, setConfirmReset] = useState(false);
  const [leaveTo, setLeaveTo] = useState<Route | null>(null);
  const [status, setStatus] = useState('');
  const lastFocused = useRef<{
    key: string;
    element: HTMLInputElement | HTMLTextAreaElement;
  } | null>(null);

  const save = useSaveTemplate();
  const reset = useResetTemplate();
  const sendTest = useSendTestEmail();

  const hasChanges = detail.fields.some((field) => draft[field.key] !== saved[field.key]);
  useUnsavedChangesWarning(hasChanges);

  const localProblem = checkDraft(detail, draft);
  const problem = serverProblem ?? (showErrors ? localProblem : null);
  // Placeholder mistakes show as soon as they are typed: the preview can't render them.
  const liveProblem =
    problem ?? (localProblem?.problem === 'UNKNOWN_VARIABLE' ? localProblem : null);

  const settledDraft = useDebouncedValue(draft, PREVIEW_DELAY_MS);
  const canPreview = checkDraft(detail, settledDraft) === null;
  const preview = useEmailPreview(detail.key, { fields: settledDraft }, canPreview);

  const update = (key: string, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (serverProblem?.field === key) setServerProblem(null);
  };

  const insertVariable = (name: string) => {
    const target = lastFocused.current;
    const key = target?.key ?? detail.fields[0]?.key;
    if (!key) return;
    const element = target?.element;
    const value = draft[key] ?? '';
    const selection = element
      ? { start: element.selectionStart ?? value.length, end: element.selectionEnd ?? value.length }
      : { start: value.length, end: value.length };
    const next = insertPlaceholder(value, name, selection);
    update(key, next.value);
    if (element) {
      requestAnimationFrame(() => {
        element.focus();
        element.setSelectionRange(next.cursor, next.cursor);
      });
    }
    setStatus(`Inserted {{${name}}}.`);
  };

  const handleSave = () => {
    if (localProblem) {
      setShowErrors(true);
      document.getElementById(fieldId(localProblem.field))?.focus();
      return;
    }
    save.mutate(
      { key: detail.key, fields: draft },
      {
        onSuccess: () => {
          notify.success({
            title: 'Email saved',
            description: `${detail.name} uses the new wording now.`,
          });
        },
        onError: (error) => {
          const found = templateProblemOf(error);
          if (found) {
            setServerProblem(found);
            document.getElementById(fieldId(found.field))?.focus();
            return;
          }
          notify.error({
            title: 'We couldn’t save the email',
            description: 'Your changes are still here. Try again.',
          });
        },
      },
    );
  };

  const handleReset = () => {
    reset.mutate(detail.key, {
      onSuccess: () => {
        setConfirmReset(false);
        notify.success({ title: 'Back to the default wording', description: detail.name });
      },
      onError: () =>
        notify.error({ title: 'We couldn’t reset the email', description: 'Try again.' }),
    });
  };

  const handleTest = () => {
    if (localProblem) {
      setShowErrors(true);
      return;
    }
    sendTest.mutate(
      { key: detail.key, fields: hasChanges ? draft : undefined },
      {
        onSuccess: ({ sentTo }) => {
          setStatus(`Test email sent to ${sentTo}.`);
          notify.success({
            title: `Sent to ${sentTo}`,
            description: 'It uses sample details, so it’s safe to forward.',
          });
        },
        onError: (error) => {
          if (isApiError(error) && error.code === CODES.rateLimited) {
            notify.warning({
              title: 'Too many test emails',
              description: 'Wait a minute, then send another one.',
            });
            return;
          }
          const found = templateProblemOf(error);
          if (found) {
            setServerProblem(found);
            return;
          }
          notify.error({ title: 'We couldn’t send the test email', description: 'Try again.' });
        },
      },
    );
  };

  const leave = (href: Route) => (hasChanges ? setLeaveTo(href) : router.push(href));

  const actions = canManage ? (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={handleTest}
        isLoading={sendTest.isPending}
        loadingLabel="Sending…"
      >
        <Send aria-hidden className="size-4" />
        Send test email
      </Button>
      {detail.customised ? (
        <Button variant="ghost" onClick={() => setConfirmReset(true)}>
          <RotateCcw aria-hidden className="size-4" />
          Reset to default
        </Button>
      ) : null}
    </div>
  ) : null;

  return (
    <>
      <PageHeader
        title={detail.name}
        description={detail.description}
        badge={
          detail.customised ? (
            <Badge tone="brand">Customised</Badge>
          ) : (
            <Badge tone="neutral">Default wording</Badge>
          )
        }
        breadcrumb={[SETTINGS_CRUMB, EMAIL_TEMPLATES_CRUMB, { label: detail.name }]}
        back={{ href: EMAIL_TEMPLATES_CRUMB.href, label: 'Email templates' }}
      />
      <PageContent>
        <p aria-live="polite" className="sr-only">
          {status}
        </p>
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
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className={cn('flex flex-col gap-5', view === 'preview' && 'max-lg:hidden')}>
            {!canManage ? (
              <Alert tone="info" title="You can look but not change">
                Editing emails needs the emails.manage permission.
              </Alert>
            ) : null}
            <section
              aria-label="Wording"
              style={enter(0).style}
              className={cn(
                'flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:p-6',
                enter(0).className,
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <h2 className="text-h4 font-semibold text-fg">Wording</h2>
                  <p className="text-body-sm text-fg-secondary">
                    Sent to {AUDIENCE_LABELS[detail.audience].who}. {editedLine(detail)}.
                  </p>
                </div>
                {actions}
              </div>
              <VariableChips
                variables={detail.variables}
                onInsert={insertVariable}
                disabled={!canManage}
              />
              <div className="flex flex-col gap-4">
                {detail.fields.map((field) => (
                  <FieldInput
                    key={field.key}
                    field={field}
                    value={draft[field.key] ?? ''}
                    readOnly={!canManage}
                    error={
                      liveProblem?.field === field.key
                        ? templateProblemMessage(liveProblem)
                        : undefined
                    }
                    onChange={(value) => update(field.key, value)}
                    onFocus={(element) => {
                      lastFocused.current = { key: field.key, element };
                    }}
                  />
                ))}
              </div>
            </section>
          </div>
          <div
            className={cn(
              'flex flex-col gap-4 lg:sticky lg:top-6',
              view === 'edit' && 'max-lg:hidden',
            )}
          >
            <EmailPreview
              email={preview.data}
              isLoading={preview.isPending && canPreview}
              isUpdating={preview.isFetching && !preview.isPending}
              error={preview.error}
              isBlocked={!canPreview}
              onRetry={() => void preview.refetch()}
            />
          </div>
        </div>

        {canManage ? (
          <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
            <p className="mr-auto text-body-sm text-fg-secondary" aria-live="polite">
              {hasChanges ? 'You have unsaved changes.' : 'All changes saved.'}
            </p>
            <Button
              variant="secondary"
              disabled={!hasChanges || save.isPending}
              onClick={() => {
                setDraft(saved);
                setServerProblem(null);
                setShowErrors(false);
              }}
            >
              Discard changes
            </Button>
            <Button
              onClick={handleSave}
              disabled={!hasChanges}
              isLoading={save.isPending}
              loadingLabel="Saving…"
            >
              Save
            </Button>
          </div>
        ) : null}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => leave(EMAIL_TEMPLATES_CRUMB.href as Route)}
            className="text-body-sm font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            Back to Email templates
          </button>
        </div>
      </PageContent>

      <DialogFrame
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        icon={RotateCcw}
        tone="warning"
        size="sm"
        title="Reset to the default wording?"
        description={`Every field in ${detail.name} goes back to the StudiPod default. Branding stays as it is.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleReset}
              isLoading={reset.isPending}
              loadingLabel="Resetting…"
            >
              Reset to default
            </Button>
          </>
        }
      />
      <LeaveDialog
        open={leaveTo !== null}
        onStay={() => setLeaveTo(null)}
        onLeave={() => {
          const target = leaveTo;
          setLeaveTo(null);
          if (target) router.push(target);
        }}
      />
    </>
  );
}

export const fieldId = (key: string) => `email-field-${key}`;

function VariableChips({
  variables,
  onInsert,
  disabled,
}: {
  variables: TemplateDetail['variables'];
  onInsert: (name: string) => void;
  disabled: boolean;
}) {
  const labelId = useId();
  if (variables.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-line-strong bg-canvas p-3">
      <p id={labelId} className="text-body-sm text-fg-secondary">
        Placeholders: click one to add it where your cursor is. Each is filled in when the email is
        sent.
      </p>
      <ul aria-labelledby={labelId} className="flex flex-wrap gap-2">
        {variables.map((variable) => (
          <li key={variable.name}>
            <button
              type="button"
              disabled={disabled}
              // Keeps the cursor in the field being edited.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onInsert(variable.name)}
              title={`${variable.label}, for example ${variable.sample}`}
              aria-label={`Insert ${variable.label} placeholder`}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface px-2.5 font-mono text-caption text-fg',
                'transition-[background-color,transform] duration-150 ease-ui-out hover:bg-brand-soft active:scale-[0.97]',
                'focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-60',
              )}
            >
              {`{{${variable.name}}}`}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FieldInput({
  field,
  value,
  readOnly,
  error,
  onChange,
  onFocus,
}: {
  field: TemplateField;
  value: string;
  readOnly: boolean;
  error: string | undefined;
  onChange: (value: string) => void;
  onFocus: (element: HTMLInputElement | HTMLTextAreaElement) => void;
}) {
  const id = fieldId(field.key);
  const label = field.required ? field.label : `${field.label} (optional)`;
  const count = `${value.length.toLocaleString('en-GB')} / ${field.maxLength.toLocaleString('en-GB')}`;
  const helper = (
    <span className="flex w-full justify-between gap-3">
      <span>{field.hint ?? ''}</span>
      <span className={cn('tabular-nums', value.length > field.maxLength && 'text-danger-text')}>
        {count}
      </span>
    </span>
  );
  const isChanged = value !== field.defaultValue;
  return (
    <div className="flex flex-col gap-1">
      {field.kind === 'line' ? (
        <TextField
          id={id}
          label={label}
          value={value}
          readOnly={readOnly}
          required={field.required}
          error={error}
          helper={helper}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => onFocus(event.currentTarget)}
          onSelect={(event) => onFocus(event.currentTarget)}
        />
      ) : (
        <TextAreaField
          id={id}
          label={label}
          value={value}
          readOnly={readOnly}
          required={field.required}
          error={error}
          helper={helper}
          rows={Math.min(8, Math.max(3, value.split('\n').length + 1))}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => onFocus(event.currentTarget)}
          onSelect={(event) => onFocus(event.currentTarget)}
        />
      )}
      {isChanged && !readOnly ? (
        <button
          type="button"
          onClick={() => onChange(field.defaultValue)}
          className="self-start text-caption font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          Use the default for {field.label.toLowerCase()}
        </button>
      ) : null}
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-2" aria-busy>
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-16 w-full" />
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[640px] w-full rounded-xl" />
    </div>
  );
}
