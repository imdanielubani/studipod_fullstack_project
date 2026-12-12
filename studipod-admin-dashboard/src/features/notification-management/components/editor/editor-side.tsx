'use client';

import { Bell } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import type { TemplateDetail, TemplateField } from '../../api/contract';
import { fillExamples } from '../../lib/fields';
import { formatChanged, formatCount, groupLabel } from '../../lib/format';
import { enter } from '../notifications-ui';

function SideCard({
  title,
  index,
  children,
}: {
  title: string;
  index: number;
  children: ReactNode;
}) {
  const motion = enter(index);
  return (
    <section
      aria-label={title}
      style={motion.style}
      className={cn(
        'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm',
        motion.className,
      )}
    >
      <h2 className="text-h4 font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, Math.max(0, max - 3)).trimEnd()}...` : text;

/** How the message looks on a phone or in the app, with sample details filled in. */
export function PreviewCard({
  detail,
  title,
  body,
}: {
  detail: TemplateDetail;
  title: string;
  body: string;
}) {
  const shownTitle = clip(fillExamples(title, detail.fields), detail.limits.title);
  const shownBody = clip(fillExamples(body, detail.fields), detail.limits.body);
  return (
    <SideCard title="Preview" index={1}>
      <div
        aria-live="polite"
        className="flex items-start gap-3 rounded-lg bg-subtle p-4 transition-colors"
      >
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-action text-on-brand"
        >
          <Bell className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-body-sm font-medium break-words text-fg">
            {shownTitle || 'No title yet'}
          </p>
          <p className="text-body-sm break-words text-fg-secondary">
            {shownBody || 'No message yet'}
          </p>
        </div>
      </div>
      <p className="text-caption text-fg-tertiary">
        {detail.channel === 'push'
          ? 'Phones and browsers may shorten long text.'
          : 'Shown in the bell and on the Notifications page.'}
      </p>
    </SideCard>
  );
}

/** The fields filled in for each person; choosing one adds it where the cursor is. */
export function FieldsCard({
  fields,
  onInsert,
  canInsert,
}: {
  fields: ReadonlyArray<TemplateField>;
  onInsert: (field: TemplateField) => void;
  canInsert: boolean;
}) {
  return (
    <SideCard title="Fields" index={2}>
      <p className="text-body-sm text-fg-secondary">
        {canInsert
          ? 'Filled in for each person. Click one to add it.'
          : 'Filled in for each person.'}
      </p>
      <ul className="flex flex-wrap gap-2">
        {fields.map((field) => (
          <li key={field.key}>
            <button
              type="button"
              disabled={!canInsert}
              onClick={() => onInsert(field)}
              title={`Example: ${field.example}`}
              className="rounded-full bg-brand-soft px-2.5 py-1 text-caption font-medium text-link transition-colors hover:bg-action hover:text-on-brand focus-visible:shadow-focus focus-visible:outline-none disabled:hover:bg-brand-soft disabled:hover:text-link"
            >
              {field.label}
            </button>
          </li>
        ))}
      </ul>
    </SideCard>
  );
}

/** Group, when it goes out, how often and who changed it last. */
export function AboutCard({ detail }: { detail: TemplateDetail }) {
  const rows = [
    { label: 'Group', value: groupLabel(detail.group) },
    { label: 'Sent when', value: detail.sentWhen },
    { label: 'Sent, 7 days', value: formatCount(detail.sentLast7Days) },
    { label: 'Last changed', value: formatChanged(detail.updatedAt) },
    { label: 'Changed by', value: detail.updatedBy?.name ?? 'No one yet' },
  ];
  return (
    <SideCard title="About" index={3}>
      <dl className="flex flex-col gap-2.5">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 text-body-sm">
            <dt className="shrink-0 text-fg-secondary">{row.label}</dt>
            <dd className="min-w-0 text-right font-medium text-fg">{row.value}</dd>
          </div>
        ))}
      </dl>
    </SideCard>
  );
}
