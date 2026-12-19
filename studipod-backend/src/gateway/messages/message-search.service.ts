import { Injectable } from '@nestjs/common';
import { Prisma } from '../../database/prisma/generated/client';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { MESSAGING_RULES as RULES } from '../../modules/messaging/messaging.constants';
import type { SearchMessagesQueryDto } from './dto/messages.dto';
import { messageNotFound } from './messages.errors';
import { messageViews, type MessageRow, type MessageView } from './message-views';

export interface SearchMatchView {
  readonly conversationId: string;
  readonly message: MessageView;
}

export interface SearchPageView {
  readonly items: SearchMatchView[];
  readonly hasMore: boolean;
}

interface MatchRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: Date;
  delivered_at: Date | null;
  seen_at: Date | null;
  removed_at: Date | null;
  edited_at: Date | null;
  deleted_at: Date | null;
  reply_to_id: string | null;
  shared_post_id: string | null;
  shared_profile_id: string | null;
  story_id: string | null;
}

/** `%`, `_` and `\` match themselves, so the words are searched as typed. */
export function likePattern(words: string): string {
  return `%${words.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

/**
 * Search in Messages: the candidate's own conversations (and study group chats they are in),
 * newest match first, by text or file
 * name. Messages they deleted for themselves, messages deleted for everyone, messages StudiPod
 * removed and message requests they deleted are never found. Edited messages match their
 * current text.
 */
@Injectable()
export class MessageSearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  async search(userId: string, query: SearchMessagesQueryDto): Promise<SearchPageView> {
    const limit = RULES.searchPageSize;
    let cursor: Prisma.Sql = Prisma.empty;
    if (query.before) {
      const before = await this.prisma.message.findFirst({
        where: {
          id: query.before,
          conversation: {
            OR: [
              { userAId: userId },
              { userBId: userId },
              { groupId: { not: null }, members: { some: { userId } } },
            ],
          },
        },
        select: { id: true, createdAt: true },
      });
      if (!before) throw messageNotFound();
      cursor = Prisma.sql`AND (m.created_at < ${before.createdAt}
        OR (m.created_at = ${before.createdAt} AND m.id < ${before.id}::uuid))`;
    }
    const pattern = likePattern(query.q);
    const rows = await this.prisma.$queryRaw<MatchRow[]>`
      SELECT m.id, m.conversation_id, m.sender_id, m.body, m.created_at,
             m.delivered_at, m.seen_at, m.removed_at, m.edited_at, m.deleted_at, m.reply_to_id,
             m.shared_post_id, m.shared_profile_id, m.story_id
      FROM messages m
      JOIN conversations c ON c.id = m.conversation_id
      WHERE (
          c.user_a_id = ${userId}::uuid
          OR c.user_b_id = ${userId}::uuid
          -- Study group chats they are in, of groups that weren't deleted.
          OR (
            c.group_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM conversation_members cm
              WHERE cm.conversation_id = c.id AND cm.user_id = ${userId}::uuid
            )
            AND EXISTS (
              SELECT 1 FROM study_groups g WHERE g.id = c.group_id AND g.status <> 'DELETED'
            )
          )
        )
        AND m.removed_at IS NULL
        AND m.deleted_at IS NULL
        AND (
          m.body ILIKE ${pattern}
          OR EXISTS (
            SELECT 1 FROM message_attachments a
            WHERE a.message_id = m.id AND a.file_name ILIKE ${pattern}
          )
        )
        AND NOT (
          c.declined_at IS NOT NULL
          AND c.accepted_at IS NULL
          AND c.requester_id <> ${userId}::uuid
          AND NOT EXISTS (
            SELECT 1 FROM partnerships p
            WHERE p.user_a_id = c.user_a_id AND p.user_b_id = c.user_b_id AND p.ended_at IS NULL
          )
        )
        AND NOT EXISTS (
          SELECT 1 FROM message_hides h WHERE h.message_id = m.id AND h.user_id = ${userId}::uuid
        )
        ${cursor}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${limit + 1}`;
    const shown = rows.slice(0, limit);
    const views = await messageViews(this.prisma, this.storage, shown.map(toMessageRow), userId);
    return {
      items: shown.flatMap((row, index) => {
        const message = views[index];
        return message ? [{ conversationId: row.conversation_id, message }] : [];
      }),
      hasMore: rows.length > limit,
    };
  }
}

function toMessageRow(row: MatchRow): MessageRow {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    deliveredAt: row.delivered_at,
    seenAt: row.seen_at,
    removedAt: row.removed_at,
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
    replyToId: row.reply_to_id,
    sharedPostId: row.shared_post_id,
    sharedProfileId: row.shared_profile_id,
    storyId: row.story_id,
  };
}
