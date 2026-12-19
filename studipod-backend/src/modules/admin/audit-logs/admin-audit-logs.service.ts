import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { describeDevice } from '../../../common/utils/client-device';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { AuditOutcome, type Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { csvCell } from '../matching/admin-matching-requests.service';
import { fullName, initialsOf } from '../users/admin-users-present';
import { AuditLogService } from './audit-log.service';
import {
  AUDIT_AREAS,
  AUDIT_TARGETS,
  KNOWN_AREA_PREFIXES,
  SESSION_TARGET_PREFIX,
  areaOf,
  asMetadata,
  redact,
  summarise,
  targetOf,
  type AuditArea,
  type AuditTargetType,
  type AuditTargetView,
} from './audit-log-views';
import { AUDIT_LOG_RULES as RULES } from './admin-audit-logs.constants';
import { auditEntryNotFound } from './admin-audit-logs.errors';

export interface AuditLogFilters {
  readonly q?: string;
  readonly administratorId?: string;
  readonly area?: AuditArea;
  readonly outcome?: 'success' | 'failure';
  /** YYYY-MM-DD, inclusive (UTC). */
  readonly from?: string;
  readonly to?: string;
  readonly targetType?: AuditTargetType;
  readonly targetId?: string;
}

export interface AuditLogQuery extends AuditLogFilters {
  readonly page?: number;
  readonly pageSize?: number;
}

export interface AuditAdministratorView {
  readonly id: string;
  readonly fullName: string;
  readonly initials: string;
  readonly email: string;
  readonly photoUrl: string | null;
}

export interface AuditRowView {
  readonly id: string;
  readonly createdAt: string;
  readonly action: string;
  readonly area: AuditArea;
  readonly areaLabel: string;
  readonly summary: string;
  readonly outcome: 'success' | 'failure';
  readonly administrator: AuditAdministratorView | null;
  readonly email: string | null;
  readonly target: AuditTargetView | null;
  readonly ipAddress: string | null;
  readonly location: string | null;
  readonly device: string | null;
}

export interface AuditDetailView extends AuditRowView {
  readonly userAgent: string | null;
  readonly requestId: string | null;
  readonly metadata: Record<string, unknown> | null;
}

export interface AuditPage {
  readonly items: AuditRowView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface AuditFiltersView {
  readonly areas: { key: string; label: string }[];
  readonly targetTypes: { key: string; label: string }[];
  readonly administrators: Omit<AuditAdministratorView, 'email'>[];
}

export interface AuditExport {
  readonly stream: Readable;
  readonly total: number;
  readonly truncated: boolean;
}

const INCLUDE = {
  administrator: {
    select: { id: true, firstName: true, lastName: true, email: true, photoKey: true },
  },
} as const satisfies Prisma.AuditLogInclude;

type Entry = Prisma.AuditLogGetPayload<{ include: typeof INCLUDE }>;

const ORDER: Prisma.AuditLogOrderByWithRelationInput[] = [{ createdAt: 'desc' }, { id: 'desc' }];

const CSV_COLUMNS = [
  'Time (UTC)',
  'Administrator',
  'Administrator email',
  'Action',
  'Summary',
  'Area',
  'Outcome',
  'Target',
  'Email entered',
  'IP address',
  'Location',
  'Device',
];

const MS_PER_DAY = 86_400_000;

/** Admin & Security › Audit log: every recorded event, newest first. Read only. */
@Injectable()
export class AdminAuditLogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly audit: AuditLogService,
  ) {}

  async list(query: AuditLogQuery): Promise<AuditPage> {
    const where = whereOf(query);
    const pageSize = query.pageSize ?? RULES.pageSize;
    const page = query.page ?? 1;
    const [total, entries] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        include: INCLUDE,
        orderBy: ORDER,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: entries.map((entry) => this.row(entry)), total, page, pageSize };
  }

  async detail(id: string): Promise<AuditDetailView> {
    const entry = isUuid(id)
      ? await this.prisma.auditLog.findUnique({ where: { id }, include: INCLUDE })
      : null;
    if (!entry) throw auditEntryNotFound();
    const metadata = asMetadata(entry.metadata);
    return {
      ...this.row(entry),
      userAgent: entry.userAgent,
      requestId: entry.requestId,
      metadata: metadata ? (redact(metadata) as Record<string, unknown>) : null,
    };
  }

  async filters(): Promise<AuditFiltersView> {
    const administrators = await this.prisma.administrator.findMany({
      where: { auditLogs: { some: {} } },
      select: { id: true, firstName: true, lastName: true, photoKey: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: RULES.filterAdministratorsMax,
    });
    return {
      areas: AUDIT_AREAS.map(({ key, label }) => ({ key, label })),
      targetTypes: AUDIT_TARGETS.map(({ key, label }) => ({ key, label })),
      administrators: administrators.map((a) => ({
        id: a.id,
        fullName: fullName(a.firstName, a.lastName),
        initials: initialsOf(a.firstName, a.lastName),
        photoUrl: this.storage.publicUrlOrNull(a.photoKey),
      })),
    };
  }

  /**
   * The filtered list as CSV, newest first, read in batches so a large log is never held in
   * memory. Recorded in the audit log before the file is sent.
   */
  async exportCsv(
    admin: AuthenticatedAdministrator,
    filters: AuditLogFilters,
    context: RequestContext,
  ): Promise<AuditExport> {
    const where = whereOf(filters);
    const total = await this.prisma.auditLog.count({ where });
    const rows = Math.min(total, RULES.exportMaxRows);
    await this.audit.record({
      action: 'admin.audit.exported',
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { filters: { ...filters }, rows, truncated: total > rows },
    });
    const stream = Readable.from(this.csvLines(where, rows));
    return { stream, total, truncated: total > rows };
  }

  private async *csvLines(where: Prisma.AuditLogWhereInput, rows: number): AsyncGenerator<string> {
    yield line(CSV_COLUMNS);
    for (let skip = 0; skip < rows; skip += RULES.exportBatchSize) {
      const entries = await this.prisma.auditLog.findMany({
        where,
        include: INCLUDE,
        orderBy: ORDER,
        skip,
        take: Math.min(RULES.exportBatchSize, rows - skip),
      });
      if (entries.length === 0) return;
      yield entries.map((entry) => line(csvRow(this.row(entry)))).join('');
    }
  }

  private row(entry: Entry): AuditRowView {
    const metadata = asMetadata(entry.metadata);
    const area = areaOf(entry.action);
    const person = entry.administrator;
    return {
      id: entry.id,
      createdAt: entry.createdAt.toISOString(),
      action: entry.action,
      area: area.key,
      areaLabel: area.label,
      summary: summarise(entry.action, metadata, entry.location),
      outcome: entry.outcome === AuditOutcome.SUCCESS ? 'success' : 'failure',
      administrator: person
        ? {
            id: person.id,
            fullName: fullName(person.firstName, person.lastName),
            initials: initialsOf(person.firstName, person.lastName),
            email: person.email,
            photoUrl: this.storage.publicUrlOrNull(person.photoKey),
          }
        : null,
      email: entry.email,
      target: targetOf(entry.action, metadata),
      ipAddress: entry.ipAddress,
      location: entry.location,
      device: entry.userAgent ? describeDevice(entry.userAgent).label : null,
    };
  }
}

const line = (cells: readonly string[]): string => `${cells.map(csvCell).join(',')}\r\n`;

function csvRow(row: AuditRowView): string[] {
  return [
    row.createdAt.replace('T', ' ').replace(/\.\d+Z$/, ''),
    row.administrator?.fullName ?? '',
    row.administrator?.email ?? '',
    row.action,
    row.summary,
    row.areaLabel,
    row.outcome === 'success' ? 'Success' : 'Failure',
    row.target ? row.target.label : '',
    row.email ?? '',
    row.ipAddress ?? '',
    row.location ?? '',
    row.device ?? '',
  ];
}

const startsWith = (prefix: string): Prisma.AuditLogWhereInput => ({
  action: { startsWith: prefix },
});

function areaWhere(area: AuditArea): Prisma.AuditLogWhereInput {
  if (area === 'other') return { AND: KNOWN_AREA_PREFIXES.map((p) => ({ NOT: startsWith(p) })) };
  const found = AUDIT_AREAS.find((a) => a.key === area);
  return { OR: (found?.prefixes ?? []).map((p: string) => startsWith(p)) };
}

function searchWhere(q: string): Prisma.AuditLogWhereInput {
  const contains = (value: string) => ({ contains: value, mode: 'insensitive' as const });
  const words = q.split(/\s+/).filter(Boolean);
  return {
    OR: [
      { email: contains(q) },
      { action: contains(q) },
      {
        administrator: {
          AND: words.map((word) => ({
            OR: [
              { firstName: contains(word) },
              { lastName: contains(word) },
              { email: contains(word) },
            ],
          })),
        },
      },
    ],
  };
}

function targetWhere(type: AuditTargetType, id: string): Prisma.AuditLogWhereInput {
  const target = AUDIT_TARGETS.find((t) => t.key === type);
  const keys: readonly string[] = target?.metadataKeys ?? [];
  return {
    OR: keys.map((key) => ({ metadata: { path: [key], equals: id } })),
    ...(type === 'session' ? { action: { startsWith: SESSION_TARGET_PREFIX } } : {}),
  };
}

/** The database filter for the list and the export. */
export function whereOf(filters: AuditLogFilters): Prisma.AuditLogWhereInput {
  const and: Prisma.AuditLogWhereInput[] = [];
  if (filters.administratorId) and.push({ administratorId: filters.administratorId });
  if (filters.outcome) {
    and.push({
      outcome: filters.outcome === 'success' ? AuditOutcome.SUCCESS : AuditOutcome.FAILURE,
    });
  }
  if (filters.from) and.push({ createdAt: { gte: new Date(`${filters.from}T00:00:00.000Z`) } });
  if (filters.to) {
    const end = new Date(new Date(`${filters.to}T00:00:00.000Z`).getTime() + MS_PER_DAY);
    and.push({ createdAt: { lt: end } });
  }
  if (filters.area) and.push(areaWhere(filters.area));
  if (filters.q) and.push(searchWhere(filters.q));
  if (filters.targetType && filters.targetId) {
    and.push(targetWhere(filters.targetType, filters.targetId));
  }
  return and.length > 0 ? { AND: and } : {};
}
