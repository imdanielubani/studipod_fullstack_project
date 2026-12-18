import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CandidateAnswers } from '../../modules/matching/matching-pool.service';
import { fullName } from '../../modules/matching/matching-pool.service';
import { initialsOf } from '../partners/partner-views';
import type { FeedViewer } from './feed-context.service';
import { loadFeedViewer } from './feed-viewer';

/** A candidate's profile sent to a chat, as the person reading the chat may see it. */
export interface SharedProfileView {
  readonly id: string;
  /**
   * False when the account is closed, suspended or blocked, or either person blocked the
   * other. Nothing else is said.
   */
  readonly isAvailable: boolean;
  readonly fullName: string | null;
  readonly initials: string | null;
  readonly avatarUrl: string | null;
  /** Their main exam ("Final FRCA"); empty without one. */
  readonly exam: string;
  /** A study partner of the person reading. */
  readonly isPartner: boolean;
  /** The person reading's own profile. */
  readonly isMe: boolean;
}

export const unavailableProfile = (id: string): SharedProfileView => ({
  id,
  isAvailable: false,
  fullName: null,
  initials: null,
  avatarUrl: null,
  exam: '',
  isPartner: false,
  isMe: false,
});

/** Active candidates the viewer may see: not blocked either way. */
const openableBy = (viewer: FeedViewer, ids: readonly string[]) => ({
  AND: [
    { id: { in: [...ids] } },
    { id: { notIn: [...viewer.blockedIds] } },
    { status: 'ACTIVE' as const },
  ],
});

/** The profile, when this person may send it to a chat (active, no block either way). */
export async function shareableProfile(
  prisma: PrismaService,
  userId: string,
  profileId: string,
): Promise<{ id: string } | null> {
  const viewer = await loadFeedViewer(prisma, userId);
  return prisma.user.findFirst({ where: openableBy(viewer, [profileId]), select: { id: true } });
}

/** Cards for these profiles as `userId` sees them; ones they may not see come back unavailable. */
export async function sharedProfileCards(
  prisma: PrismaService,
  storage: ObjectStorage,
  userId: string,
  profileIds: readonly string[],
): Promise<Map<string, SharedProfileView>> {
  const ids = [...new Set(profileIds)];
  const cards = new Map(ids.map((id) => [id, unavailableProfile(id)]));
  if (ids.length === 0) return cards;
  const viewer = await loadFeedViewer(prisma, userId);
  const rows = await prisma.user.findMany({
    where: openableBy(viewer, ids),
    select: {
      id: true,
      firstName: true,
      lastName: true,
      photoKey: true,
      onboarding: { select: { answers: true } },
    },
  });
  const examOf = new Map(
    rows.map((row) => [
      row.id,
      ((row.onboarding?.answers ?? {}) as CandidateAnswers).exam?.exams[0]?.examId,
    ]),
  );
  const examIds = [...new Set([...examOf.values()].filter((id): id is string => Boolean(id)))];
  const exams =
    examIds.length === 0
      ? []
      : await prisma.catalogueExam.findMany({
          where: { id: { in: examIds } },
          select: { id: true, name: true },
        });
  const examNames = new Map(exams.map((exam) => [exam.id, exam.name]));
  for (const row of rows) {
    const examId = examOf.get(row.id);
    cards.set(row.id, {
      id: row.id,
      isAvailable: true,
      fullName: fullName(row),
      initials: initialsOf(row),
      avatarUrl: storage.publicUrlOrNull(row.photoKey),
      exam: examId ? (examNames.get(examId) ?? '') : '',
      isPartner: viewer.partnerIds.has(row.id),
      isMe: row.id === userId,
    });
  }
  return cards;
}
