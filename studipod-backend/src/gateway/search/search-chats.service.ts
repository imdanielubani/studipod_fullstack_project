import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { ConversationViewsService } from '../messages/conversation-views.service';
import { matchRank } from './search-match';
import type { RankedItem, SearchRequest } from './search.types';

const CONVERSATION_FIELDS = {
  id: true,
  userAId: true,
  userBId: true,
  groupId: true,
  createdAt: true,
  lastMessageAt: true,
  requesterId: true,
  requestedAt: true,
  acceptedAt: true,
  declinedAt: true,
} as const satisfies Prisma.ConversationSelect;

/** Every typed word in their first or last name, any case. */
const nameHas = (words: readonly string[]): Prisma.UserWhereInput => ({
  AND: words.map((word) => ({
    OR: [
      { firstName: { contains: word, mode: 'insensitive' as const } },
      { lastName: { contains: word, mode: 'insensitive' as const } },
    ],
  })),
});

/**
 * Chats in Search, by the other person's name or the study group's name: only the
 * searcher's own, as Messages lists them (`MessagesService.list`). One-to-one conversations
 * with messages, accepted ones and those with a current partner, and the chats of the study
 * groups they are in (group not deleted). Archived chats are found too. Message requests
 * waiting for their answer (they live under Requests) and requests they deleted are not.
 * Each chat reads as Messages shows it (`ConversationViewsService`).
 */
@Injectable()
export class SearchChatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversationViews: ConversationViewsService,
  ) {}

  async search(request: SearchRequest): Promise<RankedItem[]> {
    const { userId, typedWords } = request;
    const partnerships = await this.prisma.partnership.findMany({
      where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
      select: { userAId: true, userBId: true },
    });
    const partnerIds = partnerships.map((p) => (p.userAId === userId ? p.userBId : p.userAId));
    const listed = (otherSide: 'userAId' | 'userBId'): Prisma.ConversationWhereInput => ({
      OR: [
        { lastMessageAt: { not: null } },
        { acceptedAt: { not: null } },
        { [otherSide]: { in: partnerIds } },
      ],
    });
    const rows = await this.prisma.conversation.findMany({
      where: {
        OR: [
          { userAId: userId, userB: nameHas(typedWords), AND: listed('userBId') },
          { userBId: userId, userA: nameHas(typedWords), AND: listed('userAId') },
          {
            groupId: { not: null },
            members: { some: { userId } },
            group: {
              is: {
                status: { not: 'DELETED' },
                AND: typedWords.map((word) => ({
                  name: { contains: word, mode: 'insensitive' as const },
                })),
              },
            },
          },
        ],
      },
      select: CONVERSATION_FIELDS,
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: request.scanLimit,
    });
    const views = await this.conversationViews.views(userId, rows, new Date());
    return views.flatMap((view) => {
      // A request waiting for their answer shows only under Requests.
      if (view.request && !view.request.fromMe) return [];
      const title = view.partner?.fullName ?? view.group?.name ?? '';
      const rank = matchRank(title, request.query);
      if (rank === null) return [];
      return [
        {
          rank,
          item: {
            id: view.id,
            title,
            subtitle: null,
            initials: view.partner?.initials ?? view.group?.initials ?? null,
            photoUrl: view.partner?.avatarUrl ?? null,
            kind: view.kind,
          },
        },
      ];
    });
  }
}
