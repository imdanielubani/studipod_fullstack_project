import type { PrismaService } from '../../database/prisma.service';
import { DataExportStatus } from '../../database/prisma/generated/client';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { DataExportService, exportState, nextRequestAt } from './data-export.service';

const NOW = new Date('2026-12-15T10:00:00Z');
const HOUR_MS = 3_600_000;

const request = (overrides: Record<string, unknown> = {}) => ({
  id: 'e1',
  userId: 'u1',
  status: DataExportStatus.PENDING,
  requestedAt: new Date(NOW.getTime() - HOUR_MS),
  readyAt: null,
  expiresAt: null,
  failedAt: null,
  objectKey: null,
  sizeBytes: null,
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

describe('exportState', () => {
  it('reads each stored status, and a ready file past its time as expired', () => {
    expect(exportState(null, NOW)).toBe('none');
    expect(exportState(request(), NOW)).toBe('preparing');
    expect(
      exportState(
        request({ status: DataExportStatus.READY, expiresAt: new Date(NOW.getTime() + 1) }),
        NOW,
      ),
    ).toBe('ready');
    expect(exportState(request({ status: DataExportStatus.READY, expiresAt: NOW }), NOW)).toBe(
      'expired',
    );
    expect(exportState(request({ status: DataExportStatus.FAILED }), NOW)).toBe('failed');
  });
});

describe('nextRequestAt', () => {
  it('allows one request a day', () => {
    expect(nextRequestAt(null, NOW)).toBeNull();
    expect(nextRequestAt(request(), NOW)?.toISOString()).toBe('2026-12-16T09:00:00.000Z');
    expect(
      nextRequestAt(request({ requestedAt: new Date(NOW.getTime() - 25 * HOUR_MS) }), NOW),
    ).toBeNull();
  });
});

describe('DataExportService', () => {
  function setup(latest: ReturnType<typeof request> | null, privateConfigured = true) {
    const tx = {
      $executeRaw: jest.fn(() => Promise.resolve(1)),
      userDataExport: {
        findFirst: jest.fn(() => Promise.resolve(latest)),
        create: jest.fn(() => Promise.resolve(request({ id: 'e2', requestedAt: NOW }))),
      },
    };
    const prisma = {
      userDataExport: { findFirst: jest.fn(() => Promise.resolve(latest)) },
      $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)),
    };
    const storage = {
      isPrivateConfigured: () => privateConfigured,
      signedPrivateDownloadUrl: jest.fn(() =>
        Promise.resolve({
          url: 'https://files.test/x',
          expiresAt: new Date(NOW.getTime() + 900_000),
        }),
      ),
    };
    const producer = { dataExport: jest.fn(() => Promise.resolve(true)) };
    const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
    const service = new DataExportService(
      prisma as unknown as PrismaService,
      storage as unknown as ObjectStorage,
      producer as unknown as NotificationsProducer,
      audit as unknown as AuditLogService,
    );
    return { service, tx, producer, storage };
  }

  it('queues a new request and says it is being prepared', async () => {
    const { service, producer } = setup(null);
    const view = await service.request('u1', NOW);
    expect(view).toMatchObject({ status: 'preparing', nextRequestAt: '2026-12-16T10:00:00.000Z' });
    expect(producer.dataExport).toHaveBeenCalledWith({ exportId: 'e2' });
  });

  it('refuses a second request within a day', async () => {
    const { service, producer } = setup(request());
    await expect(service.request('u1', NOW)).rejects.toMatchObject({
      code: 'DATA_EXPORT_TOO_SOON',
      meta: { nextRequestAt: '2026-12-16T09:00:00.000Z' },
    });
    expect(producer.dataExport).not.toHaveBeenCalled();
  });

  it('is unavailable without private storage', async () => {
    await expect(setup(null, false).service.request('u1', NOW)).rejects.toMatchObject({
      code: 'DATA_EXPORT_UNAVAILABLE',
    });
  });

  it('gives a short-lived link only while the file is ready', async () => {
    const ready = request({
      status: DataExportStatus.READY,
      readyAt: NOW,
      expiresAt: new Date(NOW.getTime() + 7 * 24 * HOUR_MS),
      objectKey: 'data-exports/abc.json',
      sizeBytes: 1200,
    });
    const { service, storage } = setup(ready);
    const view = await service.current('u1', NOW);
    expect(view).toMatchObject({
      status: 'ready',
      sizeBytes: 1200,
      download: { url: 'https://files.test/x' },
    });
    expect(storage.signedPrivateDownloadUrl).toHaveBeenCalledWith(
      'data-exports/abc.json',
      { fileName: 'studipod-data.json', contentType: 'application/json' },
      900,
      NOW,
    );
    const none = await setup(null).service.current('u1', NOW);
    expect(none).toMatchObject({ status: 'none', download: null, requestedAt: null });
  });
});
