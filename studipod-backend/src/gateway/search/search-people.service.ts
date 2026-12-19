import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import {
  fullName,
  MatchingPoolService,
  type PoolMember,
} from '../../modules/matching/matching-pool.service';
import { blockedIdsOf } from '../groups/group-access';
import { PartnersContextService } from '../partners/partners-context.service';
import { initialsOf } from '../partners/partner-views';
import { matchRank } from './search-match';
import type { RankedItem, SearchRequest } from './search.types';

/**
 * People in Search: exactly who the Find partners profile would open for
 * (`PartnersDiscoverService.reachable`). That is everyone Discover's pool holds (active,
 * email verified, onboarding finished, sharing an exam or, when they chose "Everyone on
 * StudiPod", a category; not invite only; no block either way), plus the searcher's partners
 * and people with a request waiting either way (invite only or not), when active, verified,
 * finished and not blocked either way. Partners and requests come first, then Discover's order.
 */
@Injectable()
export class SearchPeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly partners: PartnersContextService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
  ) {}

  async search(request: SearchRequest): Promise<RankedItem[]> {
    const { userId, query } = request;
    const [{ answers }, catalogue] = await Promise.all([
      this.partners.viewer(userId),
      this.catalogue.snapshot(),
    ]);
    const examIds = (answers.exam?.exams ?? []).map((exam) => exam.examId);
    const relatedIds = catalogue.relatedExamIds(examIds);
    const [found, tied] = await Promise.all([
      this.pool.eligible(userId, examIds, {
        relatedExamIds: relatedIds,
        nameWords: request.words,
        limit: request.scanLimit,
      }),
      this.tiedMembers(userId),
    ]);
    const seen = new Set<string>();
    const members = [...tied, ...found].filter((member) => {
      if (seen.has(member.user.id)) return false;
      seen.add(member.user.id);
      return true;
    });
    const ranked = members.flatMap((member) => {
      const rank = matchRank(fullName(member.user), query);
      return rank === null ? [] : [{ member, rank }];
    });
    const relations = await this.partners.relations(
      userId,
      ranked.map((entry) => entry.member.user.id),
    );
    const exams = { mine: new Set(examIds), related: new Set(relatedIds) };
    return ranked.map(({ member, rank }) => ({
      rank,
      item: {
        id: member.user.id,
        title: fullName(member.user),
        subtitle: sharedExamName(member, exams, catalogue),
        initials: initialsOf(member.user),
        photoUrl: this.storage.publicUrlOrNull(member.user.photoKey),
        relation: this.partners.relationOf(relations, member.user.id).relation,
      },
    }));
  }

  /**
   * Partners and people with a pending request either way, who may be shown: active, email
   * verified, onboarding finished, and no block either way.
   */
  private async tiedMembers(userId: string): Promise<PoolMember[]> {
    const now = new Date();
    const [partnerships, requests, blocked] = await Promise.all([
      this.prisma.partnership.findMany({
        where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
        select: { userAId: true, userBId: true },
      }),
      this.prisma.connectionRequest.findMany({
        where: {
          status: 'PENDING',
          expiresAt: { gt: now },
          OR: [{ senderId: userId }, { recipientId: userId }],
        },
        select: { senderId: true, recipientId: true },
      }),
      blockedIdsOf(this.prisma, userId),
    ]);
    const ids = new Set([
      ...partnerships.map((p) => (p.userAId === userId ? p.userBId : p.userAId)),
      ...requests.map((r) => (r.senderId === userId ? r.recipientId : r.senderId)),
    ]);
    for (const id of blocked) ids.delete(id);
    if (ids.size === 0) return [];
    const shown = await this.prisma.user.findMany({
      where: {
        id: { in: [...ids] },
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
        onboarding: { finishedAt: { not: null } },
      },
      select: { id: true },
    });
    const partnerIds = new Set(
      partnerships.map((p) => (p.userAId === userId ? p.userBId : p.userAId)),
    );
    const members = await this.pool.members(shown.map((row) => row.id));
    // Partners before requests, then by name, so ties in rank read in a steady order.
    return members.sort(
      (a, b) =>
        Number(partnerIds.has(b.user.id)) - Number(partnerIds.has(a.user.id)) ||
        fullName(a.user).localeCompare(fullName(b.user), 'en-GB'),
    );
  }
}

/** The exam they share with the searcher (else one in the same category), by name. */
function sharedExamName(
  member: PoolMember,
  exams: { mine: ReadonlySet<string>; related: ReadonlySet<string> },
  catalogue: CatalogueSnapshot,
): string | null {
  const theirs = (member.answers.exam?.exams ?? []).map((exam) => exam.examId);
  const examId =
    theirs.find((id) => exams.mine.has(id)) ?? theirs.find((id) => exams.related.has(id));
  return examId ? (catalogue.exam(examId)?.name ?? null) : null;
}
