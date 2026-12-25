import type { Prisma, ResourceFileType } from '../../database/prisma/generated/client';
import { fileTypeName } from './resource-uploads.service';
import type { ResourceFileTypeName, ResourceKind, ResourceSource } from './resources.constants';

// How a resource is shown: shared by the candidate library and admin Resource library.

/** Everything a resource view needs, in one Prisma select. */
export const RESOURCE_SELECT = {
  id: true,
  title: true,
  description: true,
  examId: true,
  categoryId: true,
  topic: true,
  uploaderId: true,
  fileType: true,
  sizeBytes: true,
  status: true,
  downloadCount: true,
  createdAt: true,
  editedAt: true,
  removedAt: true,
  exam: {
    select: { id: true, name: true, groupId: true, group: { select: { id: true, name: true } } },
  },
  category: { select: { id: true, name: true } },
  uploader: { select: { id: true, firstName: true, lastName: true, photoKey: true, status: true } },
} as const satisfies Prisma.ResourceSelect;

export type ResourceRow = Prisma.ResourceGetPayload<{ select: typeof RESOURCE_SELECT }>;

export interface NamedRef {
  readonly id: string;
  readonly name: string;
}

/** The candidate who added it; null means the StudiPod team. */
export interface ResourcePersonView {
  readonly id: string;
  readonly fullName: string;
  readonly photoUrl: string | null;
}

export interface ResourceView {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly fileType: ResourceFileTypeName;
  readonly kind: ResourceKind;
  readonly sizeBytes: number;
  /** The exam it is for; null when it is for a whole category. */
  readonly exam: NamedRef | null;
  /** The category: the one it is for, or its exam's category. */
  readonly category: NamedRef | null;
  /** True when it is for every exam in the category. */
  readonly isWholeCategory: boolean;
  readonly topic: string | null;
  readonly source: ResourceSource;
  readonly uploader: ResourcePersonView | null;
  readonly downloadCount: number;
  readonly status: 'live' | 'removed';
  readonly createdAt: string;
  readonly editedAt: string | null;
}

export function kindOf(type: ResourceFileTypeName): ResourceKind {
  if (type === 'pdf') return 'pdf';
  return type === 'doc' || type === 'docx' ? 'word' : 'powerpoint';
}

export function fullName(person: { firstName: string; lastName: string }): string {
  return [person.firstName.trim(), person.lastName.trim()].filter(Boolean).join(' ');
}

export function typeName(type: ResourceFileType): ResourceFileTypeName {
  return fileTypeName(type);
}

/** The view; `photoUrl` turns a stored photo key into a link. */
export function resourceView(
  row: ResourceRow,
  photoUrl: (key: string | null) => string | null,
): ResourceView {
  const type = fileTypeName(row.fileType);
  const category = row.category ?? row.exam?.group ?? null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    fileType: type,
    kind: kindOf(type),
    sizeBytes: row.sizeBytes,
    exam: row.exam ? { id: row.exam.id, name: row.exam.name } : null,
    category: category ? { id: category.id, name: category.name } : null,
    isWholeCategory: row.examId === null,
    topic: row.topic,
    source: row.uploaderId ? 'community' : 'studipod',
    uploader: row.uploader
      ? {
          id: row.uploader.id,
          fullName: fullName(row.uploader),
          photoUrl: photoUrl(row.uploader.photoKey),
        }
      : null,
    downloadCount: row.downloadCount,
    status: row.status === 'REMOVED' ? 'removed' : 'live',
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
  };
}

/** What a scope reads as: the exam name, or the category name ("Health"). */
export function scopeName(row: Pick<ResourceRow, 'exam' | 'category'>): string {
  return row.exam?.name ?? row.category?.name ?? 'your exams';
}
