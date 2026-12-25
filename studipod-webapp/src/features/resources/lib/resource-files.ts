import { COMMON_ERROR_CODES, isApiError } from '@/lib/api/api-error';

import {
  RESOURCE_ERROR_CODES,
  RESOURCE_FILE_TYPES,
  RESOURCE_RULES,
  type ResourceFileType,
} from '../api/contract';

/** What the file picker offers: the extensions and the types browsers give them. */
export const RESOURCE_ACCEPT = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
].join(',');

export type FileProblem = 'type' | 'size' | 'empty';

/** The type from the name's extension, or null for anything the library doesn't take. */
export function fileTypeOf(name: string): ResourceFileType | null {
  const extension = /\.([A-Za-z0-9]+)$/.exec(name.trim())?.[1]?.toLowerCase() ?? '';
  return (RESOURCE_FILE_TYPES as readonly string[]).includes(extension)
    ? (extension as ResourceFileType)
    : null;
}

/** Checked before anything is sent: a PDF, Word or PowerPoint file of 50 MB or less. */
export function checkFile(file: { name: string; size: number }): FileProblem | null {
  if (!fileTypeOf(file.name)) return 'type';
  if (file.size <= 0) return 'empty';
  if (file.size > RESOURCE_RULES.maxBytes) return 'size';
  return null;
}

/** "48 KB", "1.2 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const megabytes = bytes / (1024 * 1024);
  return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`;
}

/** A title from the file's name: "sepsis_notes-final.pdf" gives "sepsis notes final". */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.[A-Za-z0-9]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, RESOURCE_RULES.titleMax);
}

export const RESOURCE_PROBLEMS = [
  'emailNotVerified',
  'fileUnsupported',
  'fileTooLarge',
  'uploadNotFound',
  'tooManyUploads',
  'filesUnavailable',
  'uploadFailed',
  'notFound',
  'notOwner',
  'alreadyReported',
  'ownResource',
  'removed',
  'rateLimited',
  'offline',
  'other',
] as const;
export type ResourceProblem = (typeof RESOURCE_PROBLEMS)[number];

const BY_CODE: Record<string, ResourceProblem> = {
  [RESOURCE_ERROR_CODES.emailNotVerified]: 'emailNotVerified',
  [RESOURCE_ERROR_CODES.fileUnsupported]: 'fileUnsupported',
  [RESOURCE_ERROR_CODES.fileTooLarge]: 'fileTooLarge',
  [RESOURCE_ERROR_CODES.uploadNotFound]: 'uploadNotFound',
  [RESOURCE_ERROR_CODES.tooManyUploads]: 'tooManyUploads',
  [RESOURCE_ERROR_CODES.filesUnavailable]: 'filesUnavailable',
  [RESOURCE_ERROR_CODES.unavailable]: 'filesUnavailable',
  [RESOURCE_ERROR_CODES.uploadFailed]: 'uploadFailed',
  [RESOURCE_ERROR_CODES.notFound]: 'notFound',
  [RESOURCE_ERROR_CODES.notOwner]: 'notOwner',
  [RESOURCE_ERROR_CODES.alreadyReported]: 'alreadyReported',
  [RESOURCE_ERROR_CODES.ownResource]: 'ownResource',
  [RESOURCE_ERROR_CODES.invalidState]: 'removed',
  [COMMON_ERROR_CODES.rateLimited]: 'rateLimited',
};

/** Which message explains a failed call. */
export function resourceProblemOf(error: unknown): ResourceProblem {
  if (!isApiError(error)) return 'other';
  if (error.code === RESOURCE_ERROR_CODES.uploadFailed) return 'uploadFailed';
  if (error.status === 0) return 'offline';
  return BY_CODE[error.code] ?? 'other';
}

export type FormField = 'title' | 'description' | 'scope' | 'topic' | 'details';

/** The form fields a validation failure names (`examId`/`categoryId` are the scope). */
export function fieldsOf(error: unknown): FormField[] {
  if (!isApiError(error) || error.code !== COMMON_ERROR_CODES.validationFailed) return [];
  const fields = error.fieldErrors.map(({ field }): FormField | null => {
    if (field === 'examId' || field === 'categoryId') return 'scope';
    if (field === 'title' || field === 'description' || field === 'topic' || field === 'details') {
      return field;
    }
    return null;
  });
  return [...new Set(fields.filter((field): field is FormField => field !== null))];
}
