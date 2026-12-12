'use client';

import { FileQuestion } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { isApiError } from '@/services/http/api-error';

import {
  NOTIFICATION_ERROR_CODES as CODES,
  type EditableChannel,
  type TemplateDetail,
  type TemplateField,
} from '../../api/contract';
import { usePublishTemplate, useTemplate } from '../../api/queries';
import {
  hasStrayBrace,
  insertField,
  toDisplayText,
  toStoredText,
  unknownFieldsIn,
} from '../../lib/fields';
import { CHANNEL_LABELS, channelInSentence, formatCount, templateBadge } from '../../lib/format';
import { useLeaveGuard } from '../../lib/leave-guard';
import { useNotificationPermissions } from '../../lib/permissions';
import { unsavedLine } from '../../lib/rules';
import {
  ChangesBar,
  LeaveDialog,
  LoadErrorState,
  NoNotificationsAccess,
  STATE_BOX,
  enter,
  templatesHref,
} from '../notifications-ui';
import { SendTestDialog, targetLine } from '../templates/template-dialogs';
import { DiscardDialog, PublishDialog, SaveFailedDialog } from './editor-dialogs';
import { AboutCard, FieldsCard, PreviewCard } from './editor-side';

type Part = 'title' | 'body';

/** Why a part can't be published yet, or null. */
export function wordingProblem(
  part: Part,
  text: string,
  fields: ReadonlyArray<TemplateField>,
  max: number,
): string | null {
  if (!text.trim()) return part === 'title' ? 'Add a title.' : 'Add a message.';
  const unknown = unknownFieldsIn(text, fields)[0];
  if (unknown !== undefined) {
    return `{${unknown}} isn’t a field of this message. Use one of the fields on the right.`;
  }
  if (hasStrayBrace(text)) return 'Close the { } around the field name.';
  if (text.length > max) {
    return `${formatCount(text.length)} of ${formatCount(max)} characters. Make it shorter.`;
  }
  return null;
}

/** Notifications › Templates › a push or in-app message: wording, preview and publish. */
export function EditorPage({
  channel,
  messageKey,
}: {
  channel: EditableChannel;
  messageKey: string;
}) {
  const { canView } = useNotificationPermissions();
  const template = useTemplate(channel, messageKey, canView);
  const back = templatesHref(channel);
  const crumbs = [{ label: 'Templates', href: back }];

  if (!canView) {
    return (
      <>
        <PageHeader title="Message" breadcrumb={[...crumbs, { label: 'Message' }]} />
        <PageContent>
          <NoNotificationsAccess boxed />
        </PageContent>
      </>
    );
  }

  if (template.isPending) {
    return (
      <>
        <PageHeader
          title="Loading…"
          breadcrumb={[...crumbs, { label: 'Message' }]}
          back={{ href: back, label: 'Templates' }}
        />
        <PageContent>
          <EditorSkeleton />
        </PageContent>
      </>
    );
  }

  if (template.isError) {
    const isMissing = isApiError(template.error) && template.error.status === 404;
    return (
      <>
        <PageHeader
          title={isMissing ? 'Message not found' : 'Message'}
          breadcrumb={[...crumbs, { label: 'Message' }]}
          back={{ href: back, label: 'Templates' }}
        />
        <PageContent>
          {isMissing ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={FileQuestion}
                title="We couldn’t find this message"
                description="It may not be sent on this channel. Go back to Templates and choose it again."
                actions={
                  <Link href={back} className={buttonVariants({ variant: 'secondary' })}>
                    Back to Templates
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this message"
              error={template.error}
              onRetry={() => void template.refetch()}
              isRetrying={template.isFetching}
            />
          )}
        </PageContent>
      </>
    );
  }

  return <Editor key={template.data.updatedAt ?? 'default'} detail={template.data} />;
}

type Dialog = 'publish' | 'discard' | 'test' | 'failed' | null;

function Editor({ detail }: { detail: TemplateDetail }) {
  const { canManage } = useNotificationPermissions();
  const publish = usePublishTemplate();
  const savedTitle = toDisplayText(detail.title, detail.fields);
  const savedBody = toDisplayText(detail.body, detail.fields);
  const [title, setTitle] = useState(savedTitle);
  const [body, setBody] = useState(savedBody);
  const [fromServer, setFromServer] = useState<Partial<Record<Part, string>>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [lastReason, setLastReason] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastFocused = useRef<Part>('body');

  const changed = (title !== savedTitle ? 1 : 0) + (body !== savedBody ? 1 : 0);
  const hasChanges = changed > 0;
  const guard = useLeaveGuard(hasChanges);
  const errors: Partial<Record<Part, string>> = {
    title: wordingProblem('title', title, detail.fields, detail.limits.title) ?? fromServer.title,
    body: wordingProblem('body', body, detail.fields, detail.limits.body) ?? fromServer.body,
  };
  const problems = [errors.title, errors.body].filter(Boolean) as string[];
  const channelWord = channelInSentence(detail.channel);
  const badge = templateBadge(detail);

  const edit = (part: Part, value: string) => {
    if (part === 'title') setTitle(value);
    else setBody(value);
    setFromServer((current) => ({ ...current, [part]: undefined }));
  };

  const insert = (field: TemplateField) => {
    const part = lastFocused.current;
    const element = part === 'title' ? titleRef.current : bodyRef.current;
    const value = part === 'title' ? title : body;
    const start = element?.selectionStart ?? value.length;
    const end = element?.selectionEnd ?? value.length;
    const next = insertField(value, field.label, { start, end });
    edit(part, next.value);
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(next.cursor, next.cursor);
    });
  };

  const runPublish = (reason: string) => {
    setLastReason(reason);
    publish.mutate(
      {
        channel: detail.channel,
        key: detail.key,
        title: toStoredText(title.trim(), detail.fields),
        body: toStoredText(body.trim(), detail.fields),
        reason,
      },
      {
        onSuccess: (next) => {
          setDialog(null);
          notify.success({
            id: 'notification-published',
            title: `“${next.name}” ${channelWord} published`,
            description: 'New messages use it straight away.',
          });
        },
        onError: (error) => {
          const field = isApiError(error) ? error.meta.field : undefined;
          const part: Part | null = field === 'title' || field === 'body' ? field : null;
          if (isApiError(error) && part && error.code === CODES.unknownField) {
            setFromServer({
              [part]: 'This field isn’t one of this message’s fields. Use one on the right.',
            });
            setDialog(null);
          } else if (isApiError(error) && part && error.code === CODES.tooLong) {
            const max = typeof error.meta.max === 'number' ? error.meta.max : undefined;
            setFromServer({
              [part]: max ? `Keep it to ${formatCount(max)} characters.` : 'Make it shorter.',
            });
            setDialog(null);
          } else {
            setFailure(error);
            setDialog('failed');
          }
        },
      },
    );
  };

  const field = (part: Part) => {
    const value = part === 'title' ? title : body;
    const max = part === 'title' ? detail.limits.title : detail.limits.body;
    const count = `${formatCount(value.length)} of ${formatCount(max)} characters`;
    const common = {
      value,
      disabled: !canManage,
      error: errors[part],
      helper: count,
      onFocus: () => {
        lastFocused.current = part;
      },
    };
    return part === 'title' ? (
      <TextField
        {...common}
        ref={titleRef}
        label="Title"
        onChange={(event) => edit('title', event.target.value)}
      />
    ) : (
      <TextAreaField
        {...common}
        ref={bodyRef}
        label="Message"
        rows={4}
        onChange={(event) => edit('body', event.target.value)}
      />
    );
  };

  const formMotion = enter(0);

  return (
    <>
      <PageHeader
        title={detail.name}
        badge={
          <Badge tone={badge.tone} showDot>
            {badge.label}
          </Badge>
        }
        description={targetLine(detail)}
        breadcrumb={[
          { label: 'Templates', href: templatesHref(detail.channel) },
          { label: detail.name },
        ]}
        back={{ href: templatesHref(detail.channel), label: 'Templates' }}
        actions={
          canManage ? (
            <Button variant="secondary" onClick={() => setDialog('test')}>
              Send a test
            </Button>
          ) : undefined
        }
      />
      <PageContent>
        {!canManage ? (
          <Alert tone="info" title="You can view this message" className="mb-5">
            Changing it needs the notifications.manage permission.
          </Alert>
        ) : null}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section
            aria-label={`${CHANNEL_LABELS[detail.channel]} wording`}
            style={formMotion.style}
            className={`flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm ${formMotion.className}`}
          >
            {field('title')}
            {field('body')}
          </section>
          <div className="flex flex-col gap-5">
            <PreviewCard detail={detail} title={title} body={body} />
            <FieldsCard fields={detail.fields} onInsert={insert} canInsert={canManage} />
            <AboutCard detail={detail} />
          </div>
        </div>
        {canManage && hasChanges ? (
          <ChangesBar
            title={
              problems.length > 0
                ? `${unsavedLine(changed, 'unpublished')} · ${problems.length} error${problems.length === 1 ? '' : 's'} to fix`
                : unsavedLine(changed, 'unpublished')
            }
            detail={
              problems.length > 0
                ? (problems[0] ?? '')
                : 'Candidates get the old message until you publish.'
            }
            onDiscard={() => setDialog('discard')}
            actionLabel="Publish"
            onAction={() => setDialog('publish')}
            isActionDisabled={problems.length > 0}
            isPending={publish.isPending}
            pendingLabel="Publishing…"
          />
        ) : null}
      </PageContent>

      {dialog === 'publish' ? (
        <PublishDialog
          title={`Publish this ${channelWord} message?`}
          description={`${detail.name}. New messages use it straight away.`}
          changes={[
            ...(title !== savedTitle ? [{ label: 'Title', from: savedTitle, to: title }] : []),
            ...(body !== savedBody ? [{ label: 'Message', from: savedBody, to: body }] : []),
          ]}
          isPending={publish.isPending}
          onPublish={runPublish}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'failed' ? (
        <SaveFailedDialog
          title="We couldn’t publish it"
          error={failure}
          isRetrying={publish.isPending}
          onRetry={() => runPublish(lastReason)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'discard' ? (
        <DiscardDialog
          count={changed}
          description="The message goes back to the published one."
          onClose={() => setDialog(null)}
          onDiscard={() => {
            setTitle(savedTitle);
            setBody(savedBody);
            setFromServer({});
            setDialog(null);
            notify.info({
              id: 'notification-discarded',
              title: 'Changes discarded',
              description: 'The message is back to the published one.',
            });
          }}
        />
      ) : null}
      {dialog === 'test' ? (
        <SendTestDialog target={detail} onClose={() => setDialog(null)} />
      ) : null}
      <LeaveDialog open={guard.isAsking} onStay={guard.stay} onLeave={guard.leave} />
    </>
  );
}

function EditorSkeleton() {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]" aria-busy>
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-24 w-full" />
      </div>
      <div className="flex flex-col gap-5">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm"
          >
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
