'use client';

import { CircleAlert, FileText, LoaderCircle, Lock, Upload, X } from 'lucide-react';
import { useState, type DragEvent, type ReactNode, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import {
  IMPORT_LISTS,
  IMPORT_LIMITS_NOTE,
  LIST_INFO,
  type FileProblem,
  type ImportListKey,
} from '../../lib/import-lists';
import { SelectField } from '../shared/controls';
import { ByScreen } from '../shared/states';
import { CardHeader, ImportCardShell } from './layout';

/** The file being checked: name, size and rows (once read), with progress. */
export type CheckingFile = { name: string; bytes: number; rows: number | null; progress: number };

export type DropZoneState =
  | { kind: 'idle' }
  | { kind: 'checking'; file: CheckingFile }
  | { kind: 'invalid'; problem: FileProblem };

/** "17 KB · 17 rows"; just the size while the rows are being read. */
function fileSummary(file: CheckingFile): string {
  const size =
    file.bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(file.bytes / 1024))} KB`
      : `${(file.bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (file.rows === null) return size;
  return `${size} · ${file.rows.toLocaleString('en-GB')} ${file.rows === 1 ? 'row' : 'rows'}`;
}

/** Import from a CSV file: choose the list, drop or pick a file, or get the template. */
export function ImportCard({
  canImport,
  fileInputRef,
  list,
  onListChange,
  zone,
  onFile,
  onCancelCheck,
  onDownloadTemplate,
}: {
  canImport: boolean;
  /** The hidden file input, so popups can open the file picker too. */
  fileInputRef: RefObject<HTMLInputElement | null>;
  list: ImportListKey;
  onListChange: (list: ImportListKey) => void;
  zone: DropZoneState;
  onFile: (file: File) => void;
  onCancelCheck: () => void;
  onDownloadTemplate: () => void;
}) {
  const chooseFile = () => fileInputRef.current?.click();

  return (
    <ImportCardShell>
      <CardHeader
        icon={Upload}
        title="Import from a CSV file"
        description="Add new items or update existing ones. Importing never deletes anything, so candidates’ saved answers stay safe."
      />
      {canImport ? (
        <>
          <SelectField
            label="What are you importing?"
            value={list}
            onChange={(value) => onListChange(value as ImportListKey)}
            options={IMPORT_LISTS.map((key) => ({ value: key, label: LIST_INFO[key].label }))}
            disabled={zone.kind === 'checking'}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Clearing lets the same file be chosen again after fixing it.
              event.target.value = '';
              if (file) onFile(file);
            }}
          />
          {zone.kind === 'checking' ? (
            <CheckingCard file={zone.file} onCancel={onCancelCheck} />
          ) : (
            <DropZone problem={zone.kind === 'invalid' ? zone.problem : null} onFile={onFile}>
              <Button variant="secondary" onClick={chooseFile}>
                {zone.kind === 'invalid' ? 'Choose another file' : 'Choose file'}
              </Button>
            </DropZone>
          )}
          <TemplateBox list={list} onDownload={onDownloadTemplate} />
        </>
      ) : (
        <div className="flex gap-3 rounded-lg bg-warning-bg px-4 py-3.5">
          <Lock aria-hidden className="mt-px size-[18px] shrink-0 text-icon-warning" />
          <div className="flex flex-col gap-1">
            <p className="text-body-sm font-medium text-fg">You can export, but not import</p>
            <p className="text-body-sm text-fg-secondary">
              Importing needs the “Import examination data” permission (exams.import). Ask a Super
              Admin if you need it.
            </p>
          </div>
        </div>
      )}
    </ImportCardShell>
  );
}

/** Drop target with the file button; turns red when the chosen file can't be imported. */
function DropZone({
  problem,
  onFile,
  children,
}: {
  problem: FileProblem | null;
  onFile: (file: File) => void;
  children: ReactNode;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border-[1.5px] border-dashed px-6 py-6 text-center transition-colors duration-150 ease-ui-out sm:py-8',
        problem
          ? 'border-danger bg-danger-bg'
          : isDragging
            ? 'border-action bg-brand-soft'
            : 'border-line-strong bg-canvas',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-12 place-items-center rounded-full',
          problem ? 'bg-surface text-icon-danger' : 'bg-brand-soft text-icon-brand',
        )}
      >
        {problem ? <CircleAlert className="size-6" /> : <Upload className="size-6" />}
      </span>
      {problem ? (
        <div role="alert" className="flex flex-col gap-1">
          <p className="text-body-md font-medium text-fg">{problem.title}</p>
          <p className="max-w-[440px] text-body-sm text-fg-secondary">{problem.detail}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-body-md font-medium text-fg">
            <ByScreen phone="Choose a CSV file">Drop your CSV file here</ByScreen>
          </p>
          <p className="text-body-sm text-fg-secondary">
            <ByScreen phone="from your phone or cloud storage">
              or choose one from your computer
            </ByScreen>
          </p>
        </div>
      )}
      {children}
      <p className="text-caption text-fg-tertiary">{IMPORT_LIMITS_NOTE}</p>
    </div>
  );
}

/** The chosen file while its rows are checked against the catalogue. */
function CheckingCard({ file, onCancel }: { file: CheckingFile; onCancel: () => void }) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line p-5" aria-live="polite">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-icon-brand"
        >
          <FileText className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="truncate text-body-md font-medium text-fg">{file.name}</p>
          <p className="text-caption text-fg-secondary">{fileSummary(file)}</p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label={`Stop checking ${file.name}`}
          className="grid size-8 shrink-0 place-items-center rounded-md text-icon-strong hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div
        role="progressbar"
        aria-label={`Checking ${file.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(file.progress)}
        className="h-1.5 overflow-hidden rounded-full bg-subtle"
      >
        <div
          className="h-full rounded-full bg-action transition-[width] duration-300 ease-ui-out"
          style={{ width: `${file.progress}%` }}
        />
      </div>
      <p className="flex items-center gap-2 text-body-sm text-fg-secondary">
        <LoaderCircle aria-hidden className="size-4 animate-spin text-icon-brand" />
        Checking each row against the catalogue…
      </p>
    </div>
  );
}

/** "Exams template" with its columns and a download button. */
function TemplateBox({ list, onDownload }: { list: ImportListKey; onDownload: () => void }) {
  const { label, templateNote, templateTips } = LIST_INFO[list];
  return (
    <div className="flex flex-col gap-3 rounded-[10px] bg-subtle py-3 pr-3 pl-4 sm:flex-row sm:items-center">
      <FileText aria-hidden className="size-5 shrink-0 text-icon max-sm:hidden" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-sm font-medium text-fg">{`${label} template`}</p>
        <p className="text-caption text-fg-secondary">{templateNote}</p>
        {templateTips && (
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-caption text-fg-secondary">
            {templateTips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        )}
      </div>
      <Button variant="secondary" onClick={onDownload} className="shrink-0 max-sm:w-full">
        Download template
      </Button>
    </div>
  );
}
