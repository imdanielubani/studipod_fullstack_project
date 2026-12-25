import { format } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatClockAt } from '@/lib/clock';

import type {
  ResourceFileType,
  ResourceKind,
  ResourceReportReason,
  ResourceRow,
  ResourceStatus,
} from '../api/contract';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "19 Jun 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');
/** "19 Jun 2026, 9:38 AM". */
export const formatDateTime = (iso: string) => `${formatDay(iso)}, ${formatClockAt(iso)}`;

/** "482 KB", "3.4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const KIND_LABELS: Record<ResourceKind, string> = {
  pdf: 'PDF',
  word: 'Word',
  powerpoint: 'PowerPoint',
};

export const FILE_TYPE_LABELS: Record<ResourceFileType, string> = {
  pdf: 'PDF',
  doc: 'Word (.doc)',
  docx: 'Word (.docx)',
  ppt: 'PowerPoint (.ppt)',
  pptx: 'PowerPoint (.pptx)',
};

export const STATUS_LABELS: Record<ResourceStatus, string> = { live: 'Live', removed: 'Removed' };
export const STATUS_TONES: Record<ResourceStatus, BadgeTone> = {
  live: 'success',
  removed: 'neutral',
};

export const REASON_LABELS: Record<ResourceReportReason, string> = {
  spam: 'Spam',
  harassment: 'Harassment',
  offensive: 'Offensive or rude',
  other: 'Something else',
};

/** Who added it, as the console shows it. */
export const addedByName = (row: Pick<ResourceRow, 'uploader'>) =>
  row.uploader?.fullName ?? 'StudiPod team';

/** "PLAB 1", "PLAB 1 · Cardiology" or "Health (every exam)". */
export function scopeLabel(row: Pick<ResourceRow, 'exam' | 'category' | 'topic'>): string {
  if (row.exam) return row.topic ? `${row.exam.name} · ${row.topic}` : row.exam.name;
  return row.category ? `${row.category.name} (every exam)` : 'Not set';
}

/** "AN" from "Amara Nwosu". */
export function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return (
    (parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')
  ).toUpperCase();
}

const EXTENSIONS: ReadonlyArray<ResourceFileType> = ['pdf', 'doc', 'docx', 'ppt', 'pptx'];

/** The type a chosen file's name says, or null when it isn't one we take. */
export function fileTypeOf(fileName: string): ResourceFileType | null {
  const extension = /\.([A-Za-z0-9]+)$/.exec(fileName.trim())?.[1]?.toLowerCase() ?? '';
  return (EXTENSIONS as ReadonlyArray<string>).includes(extension)
    ? (extension as ResourceFileType)
    : null;
}
