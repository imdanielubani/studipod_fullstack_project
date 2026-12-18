import type { PrismaService } from '../../../../database/prisma.service';
import type { CatalogueStore } from '../../../catalogue/catalogue-store.service';
import type { AuditLogService } from '../../audit-logs/audit-log.service';
import {
  AdminCatalogueImportsService,
  SKIPPED_EXPORT_CHUNK,
  type SkippedRowView,
} from './admin-catalogue-imports.service';

const skipped = (n: number): SkippedRowView => ({
  row: n,
  values: [`Exam ${n}`],
  note: 'Unknown country code ZZ',
  display: { item: `Exam ${n}`, detail: 'ZZ', flag: 'Yes' },
});

function setup(found: { fileName: string; columns: string[]; skippedCount: number } | null) {
  const prisma = {
    catalogueImport: {
      findMany: jest.fn(() =>
        Promise.resolve([
          {
            id: 'i1',
            list: 'EXAMS',
            fileName: 'exams.csv',
            columns: ['name'],
            added: 1,
            updated: 2,
            unchanged: 3,
            skippedCount: 4,
            createdAt: new Date('2026-12-01T10:00:00Z'),
            administrator: null,
          },
        ]),
      ),
      findFirst: jest.fn(() => Promise.resolve(found)),
    },
    $queryRaw: jest.fn((_sql: TemplateStringsArray, from: number, to: number, _id: string) =>
      Promise.resolve([
        {
          rows: Array.from(
            { length: Math.max(0, Math.min(to, (found?.skippedCount ?? 0) - 1) - from + 1) },
            (_, i) => skipped(from + i + 2),
          ),
        },
      ]),
    ),
  };
  const service = new AdminCatalogueImportsService(
    prisma as unknown as PrismaService,
    {} as CatalogueStore,
    {} as AuditLogService,
  );
  return { service, prisma };
}

describe('AdminCatalogueImportsService history', () => {
  it('lists summaries without ever reading the skipped rows', async () => {
    const { service, prisma } = setup(null);
    const [view] = await service.list();
    const [args] = prisma.catalogueImport.findMany.mock.calls[0] as unknown as [
      { select: Record<string, unknown> },
    ];
    expect(args.select).not.toHaveProperty('skipped');
    expect(args.select).toMatchObject({ skippedCount: true });
    expect(view).toEqual({
      id: 'i1',
      fileName: 'exams.csv',
      list: 'exams',
      importedAt: '2026-12-01T10:00:00.000Z',
      by: { id: null, name: 'A former administrator' },
      added: 1,
      updated: 2,
      unchanged: 3,
      columns: ['name'],
      skippedCount: 4,
    });
  });

  it('reads one page of skipped rows, sliced by the database', async () => {
    const { service, prisma } = setup({ fileName: 'a.csv', columns: ['name'], skippedCount: 20 });
    const page = await service.skippedPage('i1', 3, 8);
    expect(page.total).toBe(20);
    expect(page.items.map((r) => r.row)).toEqual([18, 19, 20, 21]);
    expect(prisma.$queryRaw.mock.calls[0]?.slice(1)).toEqual([16, 23, 'i1']);
    const [where] = prisma.catalogueImport.findFirst.mock.calls[0] as unknown as [
      { where: { id: string; createdAt: { gte: Date } }; select: Record<string, unknown> },
    ];
    expect(where.where.id).toBe('i1');
    expect(where.select).not.toHaveProperty('skipped');
  });

  it('gives an empty page past the end without querying the rows', async () => {
    const { service, prisma } = setup({ fileName: 'a.csv', columns: ['name'], skippedCount: 5 });
    expect(await service.skippedPage('i1', 2, 8)).toEqual({
      items: [],
      total: 5,
      page: 2,
      pageSize: 8,
    });
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('is 404 for an import that is unknown or older than the history', async () => {
    const { service } = setup(null);
    await expect(service.skippedPage('nope', 1, 8)).rejects.toMatchObject({
      code: 'CATALOGUE_IMPORT_NOT_FOUND',
    });
    await expect(service.skippedForExport('nope')).rejects.toMatchObject({
      code: 'CATALOGUE_IMPORT_NOT_FOUND',
    });
  });

  it('reads every skipped row for the download a chunk at a time', async () => {
    const total = SKIPPED_EXPORT_CHUNK * 2 + 3;
    const { service, prisma } = setup({
      fileName: 'a.csv',
      columns: ['name'],
      skippedCount: total,
    });
    const { rows, fileName } = await service.skippedForExport('i1');
    const sizes: number[] = [];
    for await (const chunk of rows) sizes.push(chunk.length);
    expect(fileName).toBe('a.csv');
    expect(sizes).toEqual([SKIPPED_EXPORT_CHUNK, SKIPPED_EXPORT_CHUNK, 3]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
  });
});
