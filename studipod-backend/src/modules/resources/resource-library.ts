import type { Prisma } from '../../database/prisma/generated/client';
import {
  FILE_TYPE_TO_DB,
  KIND_TYPES,
  RESOURCE_RULES as RULES,
  type ResourceKind,
  type ResourceSort,
} from './resources.constants';

// Filters shared by the candidate library and admin Resource library: which rows a filter
// matches and in which order. Pure, so they are unit tested on their own.

export interface LibraryFilter {
  readonly search?: string;
  readonly examId?: string;
  readonly categoryId?: string;
  readonly kind?: ResourceKind;
  /** studipod: added by administrators; community: added by candidates. */
  readonly source?: 'studipod' | 'community';
  /** Only resources for these exams (or their whole categories): the "My exams" shortcut. */
  readonly examIds?: readonly string[];
  readonly categoryIdsOfExams?: readonly string[];
}

/**
 * A resource for an exam also shows under the exam's category, and a resource for a whole
 * category shows under every exam in it.
 */
export function libraryWhere(filter: LibraryFilter): Prisma.ResourceWhereInput[] {
  const and: Prisma.ResourceWhereInput[] = [];
  const search = filter.search?.trim();
  if (search) {
    and.push({
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ],
    });
  }
  if (filter.examId) {
    and.push({
      OR: [{ examId: filter.examId }, { category: { exams: { some: { id: filter.examId } } } }],
    });
  }
  if (filter.categoryId) {
    and.push({
      OR: [{ categoryId: filter.categoryId }, { exam: { groupId: filter.categoryId } }],
    });
  }
  if (filter.kind) {
    and.push({ fileType: { in: KIND_TYPES[filter.kind].map((type) => FILE_TYPE_TO_DB[type]) } });
  }
  if (filter.source === 'studipod') and.push({ uploaderId: null });
  if (filter.source === 'community') and.push({ uploaderId: { not: null } });
  if (filter.examIds) {
    and.push({
      OR: [
        { examId: { in: [...filter.examIds] } },
        { categoryId: { in: [...(filter.categoryIdsOfExams ?? [])] } },
      ],
    });
  }
  return and;
}

export function libraryOrder(sort: ResourceSort): Prisma.ResourceOrderByWithRelationInput[] {
  return sort === 'downloads'
    ? [{ downloadCount: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
    : [{ createdAt: 'desc' }, { id: 'desc' }];
}

/** A page number and size within the limits. */
export function pageOf(page?: number, pageSize?: number): { page: number; pageSize: number } {
  const size = Math.min(Math.max(pageSize ?? RULES.pageSize, 1), RULES.maxPageSize);
  return { page: Math.max(page ?? 1, 1), pageSize: size };
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export function pageView<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
  total: number,
): Page<T> {
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
