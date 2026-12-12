'use client';

import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import { ATTACHMENT_MAX_BYTES, ATTACHMENT_TYPES } from '../api/contract';

/** What the file picker offers: photos (JPG, PNG, WebP) and PDFs. */
export const ATTACHMENT_ACCEPT = ATTACHMENT_TYPES.join(',');

export type FileProblem = 'fileTooLarge' | 'fileUnsupported';

/** Checked here first, so a wrong file is explained before it uploads. */
export function fileProblemOf(file: File): FileProblem | null {
  if (!(ATTACHMENT_TYPES as readonly string[]).includes(file.type)) return 'fileUnsupported';
  if (file.size > ATTACHMENT_MAX_BYTES) return 'fileTooLarge';
  return null;
}

/** "482 KB", "3.4 MB". */
export function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A chosen file, with a preview of a photo made on this device (let go with `releaseFile`). */
export type PickedFile = { file: File; previewUrl: string | null };

export function pickFile(file: File): PickedFile {
  const canPreview = file.type !== 'application/pdf' && typeof URL.createObjectURL === 'function';
  return { file, previewUrl: canPreview ? URL.createObjectURL(file) : null };
}

export function releaseFile(picked: PickedFile | null): void {
  if (picked?.previewUrl) URL.revokeObjectURL(picked.previewUrl);
}

/** The file waiting to be sent, above the message box: a thumbnail or PDF, with Remove. */
export function ComposerFile({ picked, onRemove }: { picked: PickedFile; onRemove: () => void }) {
  const t = useTranslations('Messages.composer');
  const { file, previewUrl: preview } = picked;
  const isPdf = file.type === 'application/pdf';

  return (
    <div className="flex animate-enter items-center gap-3 rounded-lg bg-subtle py-1.5 pr-1 pl-1.5">
      {isPdf || !preview ? (
        <span className="grid size-11 shrink-0 place-items-center rounded-md bg-surface text-icon-brand">
          <ShellIcon name="file" size={22} />
        </span>
      ) : (
        // A local preview of the chosen photo: next/image can't load object URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="size-11 shrink-0 rounded-md object-cover" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-body-sm font-medium text-fg">{file.name}</p>
        <p className="text-caption text-fg-tertiary">
          {isPdf ? t('filePdf') : t('filePhoto')} · {sizeLabel(file.size)}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('removeFile', { name: file.name })}
        className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 ease-out hover:bg-line focus-visible:shadow-focus focus-visible:outline-none max-md:size-11"
      >
        <ShellIcon name="x" size={16} />
      </button>
    </div>
  );
}
