import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { scoreContext } from '../../modules/matching/match-reasons';
import { examIdsOf, scoreMatch, type MatchResult } from '../../modules/matching/match-score';
import { conversationPair } from '../../modules/conversations/conversation-pair';
import { sharesActiveGroup } from '../../modules/groups/group-membership';
import { acceptsRequests } from '../../modules/messaging/message-policy';
import { completedSessionCounts } from '../../modules/bookings/completed-sessions';
import {
  MatchingPoolService,
  type CandidateAnswers,
  type PoolMember,
} from '../../modules/matching/matching-pool.service';
import type { DiscoverQueryDto } from './dto/partners.dto';
import {
  exactFirst,
  facetsOf,
  matchesSearch,
  passesCoreFilters,
  passesPlaceFilters,
  recommendedFirst,
  sortEntries,
  viewerOf,
  type DiscoverEntry,
  type DiscoverFacets,
  type DiscoverFilters,
} from './discover-filters';
import { invalidField, partnerNotFound, type AllowanceView } from './partners.errors';
import { PartnersContextService, type RelationInfo } from './partners-context.service';
import { suggestableTimes, type SuggestableTimesView } from './partner-times';
import {
  cardView,
  presenceView,
  profileView,
  type CandidateCardView,
  type PresenceView,
  type CandidateProfileView,
  type Relation,
  type ViewContext,
} from './partner-views';

export interface PartnersOverviewView {
  readonly emailVerified: boolean;
  readonly homeCountry: string;
  /** What the viewer gave that some filters need; without it the API ignores that filter. */
  readonly viewer: { readonly hasTimezone: boolean; readonly hasSchedule: boolean };
  readonly myExams: readonly { id: string; name: string }[];
  readonly options: {
    /** Deprecated and always empty: Discover no longer filters by education level. */
    readonly educationLevels: readonly { id: string; label: string }[];
    readonly languages: readonly { code: string; label: string }[];
    readonly countries: readonly { code: string; label: string }[];
  };
  readonly rules: {
    readonly pageSize: number;
    readonly sortOptions: readonly string[];
    readonly nearTimezoneHours: number;
    readonly noteMaxLength: number;
    readonly requestExpiryDays: number;
  };
  readonly allowance: AllowanceView;
  readonly counts: { readonly partners: number; readonly received: number };
}

export interface DiscoverPageView {
  readonly total: number;
  readonly items: readonly CandidateCardView[];
  /** Language and country choices for this exam, before those two filters (and the search). */
  readonly facets: DiscoverFacets;
}

/** A Discover entry with their status as the viewer may see it. */
type ListedEntry = DiscoverEntry & { readonly presence: PresenceView };

/** Someone the viewer may see, scored, with how they stand. */
export interface Reachable {
  readonly member: PoolMember;
  readonly result: MatchResult;
  readonly relation: RelationInfo;
}

const DAY_MS = 86_400_000;

/** Find partners › Discover and the profile popup. */
@Injectable()
export class PartnersDiscoverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly context: PartnersContextService,
  ) {}

  async overview(userId: string): Promise<PartnersOverviewView> {
    const ctx = await this.context.view();
    const { user, answers } = await this.context.viewer(userId);
    const examIds = (answers.exam?.exams ?? []).map((exam) => exam.examId);
    await this.context.expireStale(userId, ctx.now);
    const [allowance, partners, received, pool] = await Promise.all([
      this.context.allowance(userId, ctx.settings, ctx.now),
      this.prisma.partnership.count({
        where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
      }),
      this.prisma.connectionRequest.count({ where: { recipientId: userId, status: 'PENDING' } }),
      this.pool.eligible(userId, examIds, {
        relatedExamIds: ctx.catalogue.relatedExamIds(examIds),
      }),
    ]);
    const { settings, catalogue } = ctx;
    const homeCountry = answers.location?.homeCountry ?? '';
    const viewer = viewerOf(answers, ctx.now);
    return {
      emailVerified: user.emailVerifiedAt !== null,
      homeCountry,
      viewer: { hasTimezone: viewer.offset !== null, hasSchedule: viewer.slots.size > 0 },
      myExams: examIds.map((id) => ({ id, name: catalogue.exam(id)?.name ?? id })),
      options: {
        educationLevels: [],
        languages: catalogue
          .listLanguages()
          .map((language) => ({ code: language.code, label: language.name })),
        countries: countriesOf(pool, homeCountry, catalogue),
      },
      rules: {
        pageSize: settings.pageSize,
        sortOptions: settings.sortOptions,
        nearTimezoneHours: settings.nearTimezoneHours,
        noteMaxLength: settings.noteMaxLength,
        requestExpiryDays: settings.requestExpiryDays,
      },
      allowance,
      counts: { partners, received },
    };
  }

  async discover(userId: string, query: DiscoverQueryDto): Promise<DiscoverPageView> {
    const ctx = await this.context.view();
    const { user, answers } = await this.context.viewer(userId);
    const myExamIds = (answers.exam?.exams ?? []).map((exam) => exam.examId);
    if (query.examId !== undefined && !myExamIds.includes(query.examId)) {
      throw invalidField('examId', 'not_yours', 'Choose one of your exams.');
    }
    // No exam chosen: "All my exams". The pool holds each person once, however many they
    // share, with people on exams in the same categories after those sharing one.
    const examIds = query.examId === undefined ? myExamIds : [query.examId];
    await this.recordDiscoverView(userId, ctx.now);
    const { settings } = ctx;
    const viewer = viewerOf(answers, ctx.now);
    const filters = filtersFrom(query, settings);
    const members = await this.pool.eligible(userId, examIds, {
      relatedExamIds: ctx.catalogue.relatedExamIds(examIds),
      // Ranked on all of the viewer's exams, primary first, even with one exam chosen.
      rankExamIds: myExamIds,
      excludeTied: true,
    });
    const [relations, connected] = await Promise.all([
      this.context.relations(
        userId,
        members.map((m) => m.user.id),
      ),
      this.context.connectedNow(
        user.showOnlineStatus,
        members.map((m) => m.user),
      ),
    ]);
    const recommended = query.recommended ?? false;
    const core = this.scored(members, relations, answers, user.showOnlineStatus, ctx, {
      examId: query.examId,
      connected,
    }).filter((entry) => passesCoreFilters(entry, viewer, filters, ctx.now));
    const entries = core
      .filter((entry) => passesPlaceFilters(entry, viewer, filters))
      .filter((entry) => matchesSearch(entry, query.q ?? '', ctx.catalogue));
    const sort = query.sort && settings.sortOptions.includes(query.sort) ? query.sort : 'best';
    // Sorting by sessions needs everyone's count; otherwise only the page's.
    const allCounts =
      sort === 'sessions' ? await this.sessionCounts(entries, ctx.now) : new Map<string, number>();
    const offset = query.offset ?? 0;
    const sorted = sortEntries(entries, sort, allCounts);
    const ordered = recommended
      ? recommendedFirst(sorted, settings.minimumScore)
      : exactFirst(sorted);
    const page = ordered.slice(offset, offset + (query.limit ?? settings.pageSize));
    const counts = sort === 'sessions' ? allCounts : await this.sessionCounts(page, ctx.now);
    return {
      total: entries.length,
      items: page.map((entry) =>
        cardView(
          entry.member,
          entry.result,
          this.context.relationOf(relations, entry.member.user.id).relation,
          {
            online: entry.online,
            presence: entry.presence,
            sessions: counts.get(entry.member.user.id) ?? 0,
            mine: answers,
          },
          ctx,
        ),
      ),
      facets: facetsOf(core, ctx.catalogue),
    };
  }

  /**
   * Everyone on the exam (or a related one) who isn't a partner, scored, whatever the score:
   * sharing an exam, or a category when they let people on related exams find them, is
   * enough to be listed. Partners never appear, on any exam (a partnership is per pair, not
   * per exam), and neither do people who sent the viewer a request (they wait in Requests).
   * For recommendations the minimum score only orders them (`recommendedFirst`). Each person
   * is scored once: on the viewer's primary exam when they share it, else their best shared
   * exam, else their best related one (`scoreMatch`). Online and last seen as Messages shows
   * them (`presenceView`, with `connected` from Messages' presence).
   */
  private scored(
    members: readonly PoolMember[],
    relations: Map<string, RelationInfo>,
    answers: CandidateAnswers,
    viewerShowsOnline: boolean,
    ctx: ViewContext,
    options: { examId: string | undefined; connected: ReadonlySet<string> },
  ): ListedEntry[] {
    const { examId, connected } = options;
    const { settings } = ctx;
    const scoring = scoreContext(ctx.catalogue, ctx.now);
    return members
      .filter((member) => listable(this.context.relationOf(relations, member.user.id).relation))
      .map((member) => ({
        member,
        result: scoreMatch(answers, member.answers, settings.weights, scoring, examId),
      }))
      .filter((item): item is { member: PoolMember; result: MatchResult } => item.result !== null)
      .map((item) => {
        const user = item.member.user;
        const presence = presenceView(user, viewerShowsOnline, ctx, connected.has(user.id));
        return { ...item, online: presence.isOnline, presence };
      });
  }

  private sessionCounts(entries: readonly DiscoverEntry[], now: Date) {
    return completedSessionCounts(
      this.prisma,
      entries.map((entry) => entry.member.user.id),
      now,
    );
  }

  async profile(userId: string, otherId: string): Promise<CandidateProfileView> {
    const ctx = await this.context.view();
    const { user, answers } = await this.context.viewer(userId);
    const found = await this.reachable(userId, answers, otherId, ctx);
    await this.prisma.matchingEvent.create({ data: { userId, kind: 'PROFILE_VIEWED' } });
    const [canMessage, sessions, connected] = await Promise.all([
      found.relation.relation === 'connected' ? true : this.canRequest(userId, otherId),
      completedSessionCounts(this.prisma, [otherId], ctx.now),
      this.context.connectedNow(user.showOnlineStatus, [found.member.user]),
    ]);
    const presence = presenceView(
      found.member.user,
      user.showOnlineStatus,
      ctx,
      connected.has(otherId),
    );
    const stats = {
      online: presence.isOnline,
      presence,
      sessions: sessions.get(otherId) ?? 0,
      mine: answers,
    };
    return {
      ...profileView(
        found.member,
        found.result,
        found.relation.relation,
        { ...found.relation, viewerExamIds: examIdsOf(answers) },
        stats,
        ctx,
      ),
      canMessage,
    };
  }

  /**
   * Whether the viewer can open a conversation with someone who isn't their partner: a
   * message request or an accepted one already joins them, or the other person's "Who can
   * message you" allows a new request. Blocks were ruled out before.
   */
  /**
   * The Connect popup's "Suggest times": the candidate's own study times still ahead, the
   * ones the other person is free for too first (only when they show their availability).
   * Anyone whose profile would open.
   */
  async suggestableTimes(userId: string, otherId: string): Promise<SuggestableTimesView> {
    const ctx = await this.context.view();
    const { answers } = await this.context.viewer(userId);
    const found = await this.reachable(userId, answers, otherId, ctx);
    return suggestableTimes(answers, found.member.answers, ctx.now);
  }

  private async canRequest(userId: string, otherId: string): Promise<boolean> {
    const [userAId, userBId] = conversationPair(userId, otherId);
    const [conversation, other] = await Promise.all([
      this.prisma.conversation.findUnique({
        where: { userAId_userBId: { userAId, userBId } },
        select: { requesterId: true, acceptedAt: true },
      }),
      this.prisma.user.findUnique({ where: { id: otherId }, select: { whoCanMessage: true } }),
    ]);
    if (conversation?.acceptedAt || conversation?.requesterId) return true;
    if (!other) return false;
    if (acceptsRequests(other.whoCanMessage)) return true;
    // "Partners and study group members": a shared active group lets them write.
    return (
      other.whoCanMessage === 'PARTNERS_GROUPS' &&
      (await sharesActiveGroup(this.prisma, userId, otherId))
    );
  }

  /**
   * The person if the viewer may see them: active, verified and finished, not blocked
   * either way, and either tied to the viewer (partner or request) or sharing an exam (or a
   * category, when they chose "Everyone on StudiPod") and not invite only, whatever the
   * score (as Discover lists them). With `examId` the match must be on that viewer's exam:
   * a connection request names it.
   */
  async reachable(
    viewerId: string,
    mine: CandidateAnswers,
    otherId: string,
    ctx: ViewContext,
    examId?: string,
  ): Promise<Reachable> {
    if (otherId === viewerId) throw partnerNotFound();
    const active = await this.prisma.user.count({
      where: {
        id: otherId,
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
        onboarding: { finishedAt: { not: null } },
      },
    });
    if (active === 0 || (await this.pool.blockedEitherWay(viewerId, otherId)))
      throw partnerNotFound();
    const [member] = await this.pool.members([otherId]);
    if (!member) throw partnerNotFound();
    const relation = this.context.relationOf(
      await this.context.relations(viewerId, [otherId]),
      otherId,
    );
    const result = scoreMatch(
      mine,
      member.answers,
      ctx.settings.weights,
      scoreContext(ctx.catalogue, ctx.now),
      examId,
    );
    if (relation.relation !== 'none') {
      return { member, result: result ?? unscored(member), relation };
    }
    const hidden = member.answers.visibility?.visibility === 'invite-only';
    if (hidden || !result) throw partnerNotFound();
    return { member, result, relation };
  }

  /** Once per candidate per day, for the admin funnel. */
  private async recordDiscoverView(userId: string, now: Date): Promise<void> {
    const since = new Date(Math.floor(now.getTime() / DAY_MS) * DAY_MS);
    const seen = await this.prisma.matchingEvent.count({
      where: { userId, kind: 'DISCOVER_VIEWED', createdAt: { gte: since } },
    });
    if (seen === 0)
      await this.prisma.matchingEvent.create({ data: { userId, kind: 'DISCOVER_VIEWED' } });
  }
}

/**
 * Who a list may show, by how they stand with the viewer: people with no request, or one
 * the viewer sent (shown as Requested). Never a partner, and never someone who sent the
 * viewer a request: they wait in Requests. The same for Discover and recommendations.
 */
export function listable(relation: Relation): boolean {
  return relation === 'none' || relation === 'requested';
}

/** A partner who no longer shares an exam: shown without a score. */
function unscored(member: PoolMember): MatchResult {
  const examId = member.answers.exam?.exams[0]?.examId ?? '';
  return {
    examId,
    theirExamId: examId,
    kind: 'exact',
    percent: 0,
    factors: [],
    sharedExamIds: [],
    primaryShared: false,
  };
}

function filtersFrom(query: DiscoverQueryDto, settings: ViewContext['settings']): DiscoverFilters {
  return {
    matchSchedule: query.matchSchedule ?? false,
    timezone: query.timezone ?? 'any',
    nearTimezoneHours: settings.nearTimezoneHours,
    language: query.language ?? null,
    country: query.country ?? null,
    onlyMyCountry: query.onlyMyCountry ?? false,
  };
}

/** Home countries of people on the viewer’s (and related) exams, and the viewer’s own, by name. */
function countriesOf(
  pool: readonly PoolMember[],
  homeCountry: string,
  catalogue: CatalogueSnapshot,
): { code: string; label: string }[] {
  const codes = new Set(pool.map((member) => member.answers.location?.homeCountry).filter(Boolean));
  if (homeCountry) codes.add(homeCountry);
  return [...codes]
    .filter((code): code is string => typeof code === 'string')
    .map((code) => ({ code, label: catalogue.countryName(code) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en-GB'));
}
