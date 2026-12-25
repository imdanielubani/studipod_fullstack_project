'use client';

import { Bold, Heading2, Italic, Link2, List, type LucideIcon } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { applyToolbar, type ToolbarAction } from '@/features/legal-management/lib/toolbar';
import { cn } from '@/lib/utils';

import { sizeLine } from '../lib/format';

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

/**
 * The article text: a Markdown textarea with a formatting toolbar (and Ctrl+B, Ctrl+I,
 * Ctrl+K), the size so far and any error. Read-only without help.manage.
 */
export function MarkdownField({
  value,
  onChange,
  bytes,
  maxBytes,
  error,
  readOnly,
}: {
  value: string;
  onChange: (value: string) => void;
  bytes: number;
  maxBytes: number;
  error: string | null;
  readOnly: boolean;
}) {
  const id = useId();
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState('');

  const apply = (action: ToolbarAction) => {
    const area = areaRef.current;
    const selection = area
      ? { start: area.selectionStart, end: area.selectionEnd }
      : { start: value.length, end: value.length };
    const edit = applyToolbar(action, value, selection);
    onChange(edit.value);
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(edit.selection.start, edit.selection.end);
    });
    setStatus(`${TOOLS.find((tool) => tool.action === action)?.label ?? 'Format'} added.`);
  };

  const handleShortcut = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const action = SHORTCUTS[event.key.toLowerCase()];
    if (!action || readOnly) return;
    event.preventDefault();
    apply(action);
  };

  return (
    <div className="flex flex-col gap-2">
      <p aria-live="polite" className="sr-only">
        {status}
      </p>
      <label htmlFor={id} className="text-body-md font-medium text-fg">
        Text
      </label>
      {readOnly ? null : (
        <div
          role="toolbar"
          aria-label="Formatting"
          aria-controls={id}
          className="flex flex-wrap gap-1"
        >
          {TOOLS.map((tool) => (
            <button
              key={tool.action}
              type="button"
              onClick={() => apply(tool.action)}
              aria-label={tool.label}
              title={tool.keys ? `${tool.label} (${tool.keys})` : tool.label}
              className="grid size-9 place-items-center rounded-md border border-line text-fg-secondary transition-colors duration-150 ease-out hover:bg-subtle hover:text-fg focus-visible:shadow-focus focus-visible:outline-none active:bg-canvas"
            >
              <tool.icon aria-hidden className="size-4" />
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={areaRef}
        id={id}
        value={value}
        readOnly={readOnly}
        spellCheck
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleShortcut}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help`}
        className={cn(
          'min-h-[360px] w-full resize-y rounded-md border bg-surface px-3 py-2.5 font-mono text-body-sm leading-relaxed text-fg outline-none',
          error
            ? 'border-danger'
            : 'border-line focus:border-focus focus:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
        )}
      />
      <p
        id={`${id}-help`}
        className={cn(
          'flex flex-wrap justify-between gap-2 text-caption',
          error ? 'text-danger-fg' : 'text-fg-secondary',
        )}
      >
        <span>{error ?? 'Markdown: ## for headings, ** for bold, _ for italic, - for lists.'}</span>
        <span className={cn(bytes > maxBytes && 'font-medium text-danger-fg')}>
          {sizeLine(bytes, maxBytes)}
        </span>
      </p>
    </div>
  );
}
