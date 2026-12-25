import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { NotificationsService } from './notifications.service';
import { RESOURCE_FANOUT_BATCH, ResourceFanout, targetExamIds } from './resource-fanout.service';

interface Options {
  resource?: object | null;
  people?: string[];
  already?: string[];
  categoryExams?: string[];
}

function setup(options: Options) {
  const resource =
    options.resource === undefined
      ? { id: 'r1', status: 'LIVE', uploaderId: null, examId: 'gb-plab-1', categoryId: null }
      : options.resource;
  const prisma = {
    resource: { findUnique: jest.fn(() => Promise.resolve(resource)) },
    catalogueExam: {
      findMany: jest.fn(() => Promise.resolve((options.categoryExams ?? []).map((id) => ({ id })))),
    },
    $queryRaw: jest.fn(() => Promise.resolve((options.people ?? []).map((id) => ({ id })))),
    notification: {
      findMany: jest.fn(() =>
        Promise.resolve((options.already ?? []).map((userId) => ({ userId }))),
      ),
    },
  };
  const notifications = { create: jest.fn(() => Promise.resolve({ id: 'n' })) };
  const producer = {
    deliver: jest.fn(() => Promise.resolve(true)),
    resourceFanout: jest.fn(() => Promise.resolve(true)),
  };
  const fanout = new ResourceFanout(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    producer as unknown as NotificationsProducer,
  );
  return { fanout, prisma, notifications, producer };
}

/** The exam ids passed into the SQL of the batch query. */
function examIdsInQuery(prisma: ReturnType<typeof setup>['prisma']): unknown[] {
  const call = prisma.$queryRaw.mock.calls[0] as unknown as unknown[];
  return call.slice(1).flatMap((value) => {
    const join = value as { values?: unknown[] };
    return Array.isArray(join?.values) ? join.values : [value];
  });
}

describe('ResourceFanout', () => {
  it('tells each candidate with the exam once, in-app and by push and email', async () => {
    const { fanout, notifications, producer, prisma } = setup({
      people: ['u1', 'u2', 'u3'],
      already: ['u2'],
    });
    const result = await fanout.sendBatch('r1');
    expect(result).toEqual({ status: 'sent', reached: 3, created: 2 });
    expect(notifications.create).toHaveBeenCalledTimes(2);
    expect(notifications.create).toHaveBeenCalledWith('u1', 'resource.added', { resourceId: 'r1' });
    expect(notifications.create).not.toHaveBeenCalledWith(
      'u2',
      expect.anything(),
      expect.anything(),
    );
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'resource.added',
      userId: 'u3',
      ref: { resourceId: 'r1' },
      channels: ['push', 'email'],
    });
    expect(producer.resourceFanout).not.toHaveBeenCalled();
    expect(examIdsInQuery(prisma)).toContain('gb-plab-1');
  });

  it('targets every exam of the category for a whole category resource', async () => {
    const { fanout, prisma } = setup({
      resource: { id: 'r1', status: 'LIVE', uploaderId: null, examId: null, categoryId: 'law' },
      categoryExams: ['gb-sqe1', 'gb-sqe2'],
      people: ['u1'],
    });
    await fanout.sendBatch('r1');
    expect(prisma.catalogueExam.findMany).toHaveBeenCalledWith({
      where: { groupId: 'law' },
      select: { id: true },
    });
    const ids = examIdsInQuery(prisma);
    expect(ids).toEqual(expect.arrayContaining(['gb-sqe1', 'gb-sqe2']));
  });

  it('queues the next batch after a full one', async () => {
    const people = Array.from(
      { length: RESOURCE_FANOUT_BATCH },
      (_, i) => `u${String(i).padStart(4, '0')}`,
    );
    const { fanout, producer } = setup({ people });
    const result = await fanout.sendBatch('r1');
    expect(result.status).toBe('sending');
    expect(producer.resourceFanout).toHaveBeenCalledWith({
      resourceId: 'r1',
      after: people.at(-1),
    });
  });

  it('skips candidate resources and removed or deleted ones', async () => {
    for (const resource of [
      null,
      { id: 'r1', status: 'REMOVED', uploaderId: null, examId: 'gb-plab-1', categoryId: null },
      { id: 'r1', status: 'LIVE', uploaderId: 'u9', examId: 'gb-plab-1', categoryId: null },
    ]) {
      const { fanout, notifications, prisma } = setup({ resource, people: ['u1'] });
      expect(await fanout.sendBatch('r1')).toEqual({ status: 'skipped' });
      expect(notifications.create).not.toHaveBeenCalled();
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    }
  });

  it('finds no exams for a category without exams', async () => {
    const { prisma } = setup({ categoryExams: [] });
    await expect(
      targetExamIds(prisma as unknown as PrismaService, { examId: null, categoryId: 'law' }),
    ).resolves.toEqual([]);
    await expect(
      targetExamIds(prisma as unknown as PrismaService, { examId: null, categoryId: null }),
    ).resolves.toEqual([]);
  });
});
