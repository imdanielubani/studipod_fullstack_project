import type { PrismaService } from '../../database/prisma.service';
import { StudyGroupStatus } from '../../database/prisma/generated/client';

// Lookups other modules need about study groups (Messages' "Who can message you"). Reads only.

type Db = Pick<PrismaService, 'groupMember'>;

/** Everyone who shares an active study group with this person (themselves left out). */
export async function groupmatesOf(prisma: Db, userId: string): Promise<Set<string>> {
  const rows = await prisma.groupMember.findMany({
    where: {
      userId: { not: userId },
      group: {
        status: StudyGroupStatus.ACTIVE,
        members: { some: { userId } },
      },
    },
    select: { userId: true },
  });
  return new Set(rows.map((row) => row.userId));
}

/** Whether two people are both members of one active study group. */
export async function sharesActiveGroup(
  prisma: Db,
  firstId: string,
  secondId: string,
): Promise<boolean> {
  if (firstId === secondId) return false;
  const found = await prisma.groupMember.findFirst({
    where: {
      userId: secondId,
      group: { status: StudyGroupStatus.ACTIVE, members: { some: { userId: firstId } } },
    },
    select: { groupId: true },
  });
  return found !== null;
}
