import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../database/prisma/generated/client';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { NotificationKey } from './notification-catalogue';
import { NotificationsService } from './notifications.service';

export const RESOURCE_ADDED_KEY: NotificationKey = 'resource.added';
/** Candidates told per job. */
export const RESOURCE_FANOUT_BATCH = 500;

export type ResourceFanoutResult =
  | { readonly status: 'skipped' }
  | { readonly status: 'sending' | 'sent'; readonly reached: number; readonly created: number };

/** The exams a resource is for: its exam, or every exam in its category. */
export async function targetExamIds(
  prisma: PrismaService,
  resource: { readonly examId: string | null; readonly categoryId: string | null },
): Promise<string[]> {
  if (resource.examId) return [resource.examId];
  if (!resource.categoryId) return [];
  const exams = await prisma.catalogueExam.findMany({
    where: { groupId: resource.categoryId },
    select: { id: true },
  });
  return exams.map((exam) => exam.id);
}

/**
 * Tells candidates about a StudiPod team resource, in the worker, one batch per job: active
 * candidates whose My exams (onboarding exam answers) include its exam, or any exam in its
 * category, in id order. Each gets the in-app notice once (a retried batch never adds a
 * second) and push and email through the usual deliveries, where their "Resources"
 * preferences (email off by default) and quiet hours apply. Nothing for a resource that was
 * removed or deleted before its batch ran.
 */
@Injectable()
export class ResourceFanout {
  private readonly logger = new Logger(ResourceFanout.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly producer: NotificationsProducer,
  ) {}

  async sendBatch(resourceId: string, after?: string): Promise<ResourceFanoutResult> {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { id: true, status: true, uploaderId: true, examId: true, categoryId: true },
    });
    if (!resource || resource.status !== 'LIVE' || resource.uploaderId !== null) {
      return { status: 'skipped' };
    }
    const examIds = await targetExamIds(this.prisma, resource);
    const ids = examIds.length === 0 ? [] : await this.batch(examIds, after);
    const already = await this.alreadyTold(resource.id, ids);
    const ref = { resourceId: resource.id };
    let created = 0;
    for (const userId of ids) {
      if (already.has(userId)) continue;
      if (await this.notifications.create(userId, RESOURCE_ADDED_KEY, ref)) created += 1;
      await this.producer.deliver({
        notificationKey: RESOURCE_ADDED_KEY,
        userId,
        ref,
        channels: ['push', 'email'],
      });
    }
    const last = ids.at(-1);
    const done = ids.length < RESOURCE_FANOUT_BATCH;
    if (!done && last) {
      const queued = await this.producer.resourceFanout({ resourceId: resource.id, after: last });
      if (!queued) throw new Error('Could not queue the next resource batch');
    }
    if (done) this.logger.log(`Resource ${resource.id}: candidates told`);
    return { status: done ? 'sent' : 'sending', reached: ids.length, created };
  }

  /** Active candidates with one of the exams, after `after`, in id order. */
  private async batch(examIds: readonly string[], after?: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT u.id::text AS id
      FROM users u
      JOIN candidate_onboarding o ON o.user_id = u.id
      WHERE u.status = 'ACTIVE'
        ${after ? Prisma.sql`AND u.id > ${after}::uuid` : Prisma.empty}
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(o.answers -> 'exam' -> 'exams') = 'array'
              THEN o.answers -> 'exam' -> 'exams' ELSE '[]'::jsonb END
          ) e
          WHERE e ->> 'examId' IN (${Prisma.join([...examIds])})
        )
      ORDER BY u.id
      LIMIT ${RESOURCE_FANOUT_BATCH}`;
    return rows.map((row) => row.id);
  }

  private async alreadyTold(resourceId: string, userIds: readonly string[]): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const rows = await this.prisma.notification.findMany({
      where: {
        type: RESOURCE_ADDED_KEY,
        userId: { in: [...userIds] },
        data: { path: ['resourceId'], equals: resourceId },
      },
      select: { userId: true },
    });
    return new Set(rows.map((row) => row.userId));
  }
}
