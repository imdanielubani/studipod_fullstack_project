import type { PrismaService } from '../../database/prisma.service';
import { deliveryStatus } from '../../modules/messaging/message-rules';
import {
  MESSAGING_RULES as RULES,
  type DeliveryStatus,
} from '../../modules/messaging/messaging.constants';

/** The message a reply quotes. Its text is null when it was removed or deleted for everyone. */
export interface ReplyView {
  readonly id: string;
  readonly fromMe: boolean;
  readonly text: string | null;
  readonly isRemoved: boolean;
  readonly isDeleted: boolean;
}

/** One emoji on a message: how many people chose it and whether this person did. */
export interface ReactionView {
  readonly emoji: string;
  readonly count: number;
  readonly isMine: boolean;
}

export interface MessageView {
  readonly id: string;
  readonly fromMe: boolean;
  /** Null when StudiPod removed it or the sender deleted it for everyone. */
  readonly text: string | null;
  readonly at: string;
  readonly status: DeliveryStatus | null;
  /** Removed by StudiPod. */
  readonly isRemoved: boolean;
  /** Deleted for everyone by the sender. */
  readonly isDeleted: boolean;
  /** When the sender last changed the text; null if never. */
  readonly editedAt: string | null;
  readonly replyTo: ReplyView | null;
  readonly reactions: ReactionView[];
}

/** The columns a message view is drawn from. */
export interface MessageRow {
  readonly id: string;
  readonly senderId: string;
  readonly body: string;
  readonly createdAt: Date;
  readonly deliveredAt: Date | null;
  readonly seenAt: Date | null;
  readonly removedAt: Date | null;
  readonly editedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly replyToId: string | null;
}

interface QuotedRow {
  readonly id: string;
  readonly senderId: string;
  readonly body: string;
  readonly removedAt: Date | null;
  readonly deletedAt: Date | null;
}

/** Replies and reactions for a set of messages, loaded together. */
export interface MessageDetails {
  readonly quoted: ReadonlyMap<string, QuotedRow>;
  readonly reactions: ReadonlyMap<string, readonly { userId: string; emoji: string }[]>;
}

const NO_DETAILS: MessageDetails = { quoted: new Map(), reactions: new Map() };

/** Longest quoted text in a reply; the rest is cut with "…". */
export const REPLY_PREVIEW_MAX = 200;

const isGone = (row: { removedAt: Date | null; deletedAt: Date | null }): boolean =>
  row.removedAt !== null || row.deletedAt !== null;

function preview(body: string): string {
  return body.length > REPLY_PREVIEW_MAX ? `${body.slice(0, REPLY_PREVIEW_MAX - 1)}…` : body;
}

/** The emojis on one message, in the order they are offered. */
function reactionViews(
  rows: readonly { userId: string; emoji: string }[],
  userId: string,
): ReactionView[] {
  const order: readonly string[] = RULES.reactions;
  const byEmoji = new Map<string, { count: number; isMine: boolean }>();
  for (const row of rows) {
    const entry = byEmoji.get(row.emoji) ?? { count: 0, isMine: false };
    byEmoji.set(row.emoji, {
      count: entry.count + 1,
      isMine: entry.isMine || row.userId === userId,
    });
  }
  return [...byEmoji.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([emoji, entry]) => ({ emoji, ...entry }));
}

export function messageView(
  row: MessageRow,
  userId: string,
  details: MessageDetails = NO_DETAILS,
): MessageView {
  const fromMe = row.senderId === userId;
  const gone = isGone(row);
  const quoted = row.replyToId ? details.quoted.get(row.replyToId) : undefined;
  return {
    id: row.id,
    fromMe,
    text: gone ? null : row.body,
    at: row.createdAt.toISOString(),
    status: fromMe ? deliveryStatus(row) : null,
    isRemoved: row.removedAt !== null,
    isDeleted: row.removedAt === null && row.deletedAt !== null,
    editedAt: gone || !row.editedAt ? null : row.editedAt.toISOString(),
    replyTo: quoted
      ? {
          id: quoted.id,
          fromMe: quoted.senderId === userId,
          text: isGone(quoted) ? null : preview(quoted.body),
          isRemoved: quoted.removedAt !== null,
          isDeleted: quoted.removedAt === null && quoted.deletedAt !== null,
        }
      : null,
    reactions: gone ? [] : reactionViews(details.reactions.get(row.id) ?? [], userId),
  };
}

/** The quoted messages and reactions of these messages. */
export async function loadDetails(
  prisma: PrismaService,
  rows: readonly MessageRow[],
): Promise<MessageDetails> {
  if (rows.length === 0) return NO_DETAILS;
  const replyIds = [...new Set(rows.flatMap((row) => (row.replyToId ? [row.replyToId] : [])))];
  const shownIds = rows.filter((row) => !isGone(row)).map((row) => row.id);
  const [quoted, reactions] = await Promise.all([
    replyIds.length === 0
      ? Promise.resolve([])
      : prisma.message.findMany({
          where: { id: { in: replyIds } },
          select: { id: true, senderId: true, body: true, removedAt: true, deletedAt: true },
        }),
    shownIds.length === 0
      ? Promise.resolve([])
      : prisma.messageReaction.findMany({
          where: { messageId: { in: shownIds } },
          orderBy: { createdAt: 'asc' },
          select: { messageId: true, userId: true, emoji: true },
        }),
  ]);
  const byMessage = new Map<string, { userId: string; emoji: string }[]>();
  for (const reaction of reactions) {
    byMessage.set(reaction.messageId, [...(byMessage.get(reaction.messageId) ?? []), reaction]);
  }
  return { quoted: new Map(quoted.map((row) => [row.id, row])), reactions: byMessage };
}

/** Message views with their replies and reactions. */
export async function messageViews(
  prisma: PrismaService,
  rows: readonly MessageRow[],
  userId: string,
): Promise<MessageView[]> {
  const details = await loadDetails(prisma, rows);
  return rows.map((row) => messageView(row, userId, details));
}
