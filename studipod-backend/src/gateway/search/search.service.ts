import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../database/prisma.service';
import { STATUS_FROM_DB } from '../../modules/bookings/bookings.constants';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { groupInitials } from '../../modules/groups/group-rules';
import { GroupsService } from '../groups/groups.service';
import { myExamChoices } from '../exams/my-exams-answers';
import type { OnboardingAnswers } from '../onboarding/onboarding.types';
import type { SearchQueryDto } from './dto/search.dto';
import { SearchChatsService } from './search-chats.service';
import { bestRank, byRank, MATCH_RANK, normalise, searchWords } from './search-match';
import { SearchPeopleService } from './search-people.service';
import { SearchPostsService } from './search-posts.service';
import { SEARCH_RULES, SEARCH_TYPES, type SearchType } from './search.constants';
import type { RankedItem, SearchRequest, SearchSectionView, SearchView } from './search.types';

/** Lower case as typed (accents kept), each word once: Prisma `contains` filters. */
function typedWordsOf(query: string): string[] {
  return [
    ...new Set(
      query
        .toLocaleLowerCase('en-GB')
        .split(/\s+/)
        .filter((word) => word !== '' && normalise(word) !== ''),
    ),
  ];
}

export const cursorNeedsOneType = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Choose one section to see more of it.',
    details: [{ field: 'cursor', issue: 'one_type' }],
  });

/**
 * Global search in the webapp: people, Feed posts and reels, exams, study groups, the
 * candidate's sessions and chats, each section ranked (exact name, then starts with, then a
 * word starting with, then containing) and cut to `limit`. Who and what may be shown follows
 * the rules of the screen that owns it: Find partners for people, the Feed for posts, the
 * Exam directory for exams, Groups for groups, Sessions and Messages for the candidate's own
 * sessions and chats.
 */
@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
    private readonly groups: GroupsService,
    private readonly people: SearchPeopleService,
    private readonly chats: SearchChatsService,
    private readonly posts: SearchPostsService,
  ) {}

  async search(userId: string, query: SearchQueryDto): Promise<SearchView> {
    const types = SEARCH_TYPES.filter((type) => !query.types || query.types.includes(type));
    if (query.cursor !== undefined && types.length !== 1) throw cursorNeedsOneType();
    const offset = query.cursor === undefined ? 0 : Number(query.cursor);
    const limit = query.limit ?? SEARCH_RULES.defaultLimit;
    const request: SearchRequest = {
      userId,
      query: query.q,
      words: searchWords(query.q),
      typedWords: typedWordsOf(query.q),
      scanLimit: SEARCH_RULES.scanLimit,
    };
    const sections = await Promise.all(
      types.map(async (type): Promise<SearchSectionView> => {
        const ranked = request.words.length === 0 ? [] : await this.section(type, request);
        const ordered = byRank(ranked.map(({ item, rank }) => ({ row: item, rank })));
        const end = offset + limit;
        return {
          type,
          items: ordered.slice(offset, end),
          nextCursor: end < ordered.length ? String(end) : null,
        };
      }),
    );
    return { query: query.q, sections };
  }

  private section(type: SearchType, request: SearchRequest): Promise<RankedItem[]> {
    switch (type) {
      case 'people':
        return this.people.search(request);
      case 'posts':
        return this.posts.search(request);
      case 'exams':
        return this.exams(request);
      case 'groups':
        return this.studyGroups(request);
      case 'sessions':
        return this.sessions(request);
      case 'chats':
        return this.chats.search(request);
    }
  }

  /**
   * Exams the Exam directory lists (live, in a country StudiPod shows), by name, or by the
   * body that runs it. The candidate's own exams first, then the directory's order.
   */
  private async exams(request: SearchRequest): Promise<RankedItem[]> {
    const [catalogue, onboarding] = await Promise.all([
      this.catalogue.snapshot(),
      this.prisma.candidateOnboarding.findUnique({
        where: { userId: request.userId },
        select: { answers: true },
      }),
    ]);
    const answers = (onboarding?.answers ?? {}) as OnboardingAnswers;
    const mine = new Set(myExamChoices(answers).map((choice) => choice.examId));
    const exams = catalogue.listDirectoryExams();
    const ordered = [
      ...exams.filter((exam) => mine.has(exam.id)),
      ...exams.filter((exam) => !mine.has(exam.id)),
    ];
    return ordered.flatMap((exam) => {
      const byName = bestRank([exam.name], request.query);
      const rank =
        byName ??
        (bestRank([exam.organisation], request.query) === null ? null : MATCH_RANK.contains);
      if (rank === null) return [];
      return [
        {
          rank,
          item: {
            id: exam.id,
            title: exam.name,
            subtitle: [exam.organisation, catalogue.countryName(exam.countryCode)]
              .filter(Boolean)
              .join(' · '),
            initials: null,
            photoUrl: null,
            isMine: mine.has(exam.id),
          },
        },
      ];
    });
  }

  /**
   * Study groups by name: the ones the candidate is in and the ones Groups › Discover would
   * show them (`GroupsService.searchableWhere`). Invite-only groups they aren't in never
   * show. Their own groups first, then biggest first.
   */
  private async studyGroups(request: SearchRequest): Promise<RankedItem[]> {
    const { userId, typedWords } = request;
    const visible = await this.groups.searchableWhere(userId);
    const [rows, catalogue] = await Promise.all([
      this.prisma.studyGroup.findMany({
        where: {
          AND: [
            visible,
            ...typedWords.map((word) => ({
              name: { contains: word, mode: 'insensitive' as const },
            })),
          ],
        },
        select: {
          id: true,
          name: true,
          examId: true,
          members: { where: { userId }, select: { role: true } },
          _count: { select: { members: true } },
        },
        orderBy: [{ members: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'asc' }],
        take: request.scanLimit,
      }),
      this.catalogue.snapshot(),
    ]);
    const ordered = [
      ...rows.filter((row) => row.members.length > 0),
      ...rows.filter((row) => row.members.length === 0),
    ];
    return ordered.flatMap((row) => {
      const rank = bestRank([row.name], request.query);
      if (rank === null) return [];
      return [
        {
          rank,
          item: {
            id: row.id,
            title: row.name,
            subtitle: row.examId ? (catalogue.exam(row.examId)?.name ?? null) : null,
            initials: groupInitials(row.name),
            photoUrl: null,
            isMine: row.members.length > 0,
            memberCount: row._count.members,
          },
        },
      ];
    });
  }

  /** The candidate's own sessions (they have a seat), by title or subject, newest first. */
  private async sessions(request: SearchRequest): Promise<RankedItem[]> {
    const { userId, typedWords } = request;
    const rows = await this.prisma.studySession.findMany({
      where: {
        participants: { some: { userId } },
        AND: typedWords.map((word) => ({
          OR: [
            { title: { contains: word, mode: 'insensitive' as const } },
            { subject: { contains: word, mode: 'insensitive' as const } },
          ],
        })),
      },
      select: { id: true, title: true, subject: true, status: true, startsAt: true },
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      take: request.scanLimit,
    });
    return rows.flatMap((row) => {
      const byTitle = bestRank([row.title], request.query);
      const rank =
        byTitle ?? (bestRank([row.subject], request.query) === null ? null : MATCH_RANK.contains);
      if (rank === null) return [];
      return [
        {
          rank,
          item: {
            id: row.id,
            title: row.title,
            subtitle: row.subject || null,
            initials: null,
            photoUrl: null,
            startsAt: row.startsAt.toISOString(),
            status: STATUS_FROM_DB[row.status] ?? 'cancelled',
          },
        },
      ];
    });
  }
}
