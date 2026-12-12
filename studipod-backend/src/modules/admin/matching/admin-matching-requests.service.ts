import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { fullName } from '../users/admin-users-present';
import { ADMIN_MATCHING_RULES as RULES, type RequestStatus } from './admin-matching.constants';
import type { RequestsExportQueryDto, RequestsQueryDto } from './dto/admin-matching.dto';

export interface RequestLogItem {
  readonly id: string;
  readonly sender: { readonly id: string; readonly name: string };
  readonly recipient: { readonly id: string; readonly name: string };
  readonly examId: string;
  readonly examName: string;
  readonly matchPercent: number;
  readonly status: RequestStatus;
  readonly createdAt: string;
  readonly respondedAt: string | null;
  readonly expiresAt: string;
  readonly hasNote: boolean;
}

export interface RequestLogPage {
  readonly items: readonly RequestLogItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

const STATUS_TO_DB = {
  pending: 'PENDING',
  accepted: 'ACCEPTED',
  declined: 'DECLINED',
  withdrawn: 'WITHDRAWN',
  expired: 'EXPIRED',
} as const satisfies Record<RequestStatus, string>;

const PERSON = { select: { id: true, firstName: true, lastName: true } } as const;
const CSV_COLUMNS = [
  'Request ID',
  'Sender',
  'Recipient',
  'Exam',
  'Match %',
  'Status',
  'Sent',
  'Answered',
  'Expires',
  'Has note',
];

/** "=cmd" and friends become text in spreadsheets; quotes and commas are escaped. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Matching › Activity › Requests: who asked whom. The private note is never returned. */
@Injectable()
export class AdminMatchingRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
  ) {}

  async list(query: RequestsQueryDto): Promise<RequestLogPage> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.defaultPageSize;
    const where = whereOf(query);
    const [total, items] = await Promise.all([
      this.prisma.connectionRequest.count({ where }),
      this.rows(where, (page - 1) * pageSize, pageSize),
    ]);
    return { items, total, page, pageSize };
  }

  async exportCsv(query: RequestsExportQueryDto): Promise<string> {
    const items = await this.rows(whereOf(query), 0, RULES.exportMaxRows);
    const lines = items.map((item) =>
      [
        item.id,
        item.sender.name,
        item.recipient.name,
        item.examName,
        String(item.matchPercent),
        item.status,
        item.createdAt,
        item.respondedAt ?? '',
        item.expiresAt,
        item.hasNote ? 'yes' : 'no',
      ]
        .map(csvCell)
        .join(','),
    );
    return `${[CSV_COLUMNS.join(','), ...lines].join('\r\n')}\r\n`;
  }

  private async rows(
    where: Prisma.ConnectionRequestWhereInput,
    skip: number,
    take: number,
  ): Promise<RequestLogItem[]> {
    const now = new Date();
    const [catalogue, rows] = await Promise.all([
      this.store.snapshot(),
      this.prisma.connectionRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          examId: true,
          matchPercent: true,
          status: true,
          createdAt: true,
          respondedAt: true,
          expiresAt: true,
          note: true,
          sender: PERSON,
          recipient: PERSON,
        },
      }),
    ]);
    return rows.map((row) => ({
      id: row.id,
      sender: { id: row.sender.id, name: fullName(row.sender.firstName, row.sender.lastName) },
      recipient: {
        id: row.recipient.id,
        name: fullName(row.recipient.firstName, row.recipient.lastName),
      },
      examId: row.examId,
      examName: catalogue.exam(row.examId)?.name ?? row.examId,
      matchPercent: row.matchPercent,
      status: row.status === 'PENDING' && row.expiresAt <= now ? 'expired' : statusOf(row.status),
      createdAt: row.createdAt.toISOString(),
      respondedAt: row.respondedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt.toISOString(),
      hasNote: row.note !== null && row.note !== '',
    }));
  }
}

export function statusOf(status: string): RequestStatus {
  return (
    (Object.keys(STATUS_TO_DB) as RequestStatus[]).find((key) => STATUS_TO_DB[key] === status) ??
    'pending'
  );
}

function whereOf(query: RequestsExportQueryDto): Prisma.ConnectionRequestWhereInput {
  const needle = query.q?.trim();
  const nameMatch = (text: string): Prisma.UserWhereInput => ({
    OR: [
      { firstName: { contains: text, mode: 'insensitive' } },
      { lastName: { contains: text, mode: 'insensitive' } },
    ],
  });
  const parts: Prisma.ConnectionRequestWhereInput[] = [];
  if (query.status) parts.push(statusWhere(query.status));
  if (query.examId) parts.push({ examId: query.examId });
  if (needle) parts.push({ OR: [{ sender: nameMatch(needle) }, { recipient: nameMatch(needle) }] });
  return parts.length > 0 ? { AND: parts } : {};
}

/** Pending past expiry counts as expired, before the sweep marks it. */
function statusWhere(status: RequestStatus): Prisma.ConnectionRequestWhereInput {
  const now = new Date();
  if (status === 'pending') return { status: 'PENDING', expiresAt: { gt: now } };
  if (status === 'expired') {
    return { OR: [{ status: 'EXPIRED' }, { status: 'PENDING', expiresAt: { lte: now } }] };
  }
  return { status: STATUS_TO_DB[status] };
}
