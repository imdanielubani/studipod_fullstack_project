import type { PrismaService } from '../../../src/database/prisma.service';

/**
 * Puts a candidate on Plus the way StudiPod does without payment: a complimentary Plus with
 * no end date (and the users.plan cache that goes with it).
 */
export async function givePlus(prisma: PrismaService, userId: string): Promise<void> {
  const plus = await prisma.billingPlan.findUniqueOrThrow({ where: { key: 'plus' } });
  await prisma.billingOverride.create({
    data: { userId, planId: plus.id, reason: 'Plus for this test', startsAt: new Date(0) },
  });
  await prisma.user.update({ where: { id: userId }, data: { plan: 'PLUS' } });
}
