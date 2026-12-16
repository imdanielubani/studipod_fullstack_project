import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { MESSAGING_RULES as RULES } from '../../modules/messaging/messaging.constants';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import { EventNotifications } from '../../modules/notifications/event-notifications.service';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import { messageViews, type MessageRow, type MessageView } from './message-views';
import {
  invalidField,
  messageNotFound,
  notAllowed,
  notEditable,
  restricted,
} from './messages.errors';
import { MessagesService, type ConversationRow } from './messages.service';

interface Target {
  readonly conversation: ConversationRow;
  readonly message: MessageRow;
  /** Everyone whose app reloads the message: both people, or the group chat's members. */
  readonly audience: readonly string[];
}

/**
 * Changes to sent messages: the sender edits the text (15 minutes) or deletes it for everyone
 * (24 hours), and anyone in the conversation reacts with one emoji. Everyone's apps are told
 * (both people, or every member of a study group's chat).
 * Earlier texts and deleted messages are kept for Moderation, never shown to candidates.
 */
@Injectable()
export class MessageChangesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messages: MessagesService,
    private readonly cases: ModerationCasesService,
    private readonly events: NotificationEvents,
    private readonly storage: ObjectStorage,
    private readonly notices: EventNotifications,
  ) {}

  async edit(
    userId: string,
    conversationId: string,
    messageId: string,
    text: string,
  ): Promise<MessageView> {
    const { conversation, message, audience } = await this.target(
      userId,
      conversationId,
      messageId,
    );
    const now = new Date();
    this.ownChange(message, userId, now, RULES.editWindowMs, 'edit');
    // A file's caption can change; a file sent without one has no words to edit.
    if (message.body === '') throw notEditable('Only a message’s words can be edited.');
    // The sender may still correct their one message while a request waits.
    await this.canWrite(userId, conversation, now, { allowOwnRequest: true });
    const body = text.trim();
    if (body.length === 0 || body.length > RULES.textMax) {
      throw invalidField('text', 'length', 'Write a message of up to 2000 characters.');
    }
    if (body === message.body) return this.view(message, userId);
    const changed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.message.updateMany({
        where: { id: message.id, body: message.body, removedAt: null, deletedAt: null },
        data: { body, editedAt: now },
      });
      if (count === 0) return false;
      await tx.messageEdit.create({
        data: { messageId: message.id, body: message.body, editedAt: now },
      });
      return true;
    });
    if (!changed) throw notEditable('This message changed meanwhile. Try again.');
    this.events.messageChanged(audience, conversationId, message.id);
    return this.reload(message.id, userId);
  }

  /** Neither person sees the text any more; doing it twice changes nothing. */
  async deleteForEveryone(userId: string, conversationId: string, messageId: string) {
    const { message, audience } = await this.target(userId, conversationId, messageId);
    if (message.senderId === userId && message.deletedAt && !message.removedAt) return;
    const now = new Date();
    this.ownChange(message, userId, now, RULES.deleteForEveryoneWindowMs, 'delete');
    await this.prisma.$transaction([
      this.prisma.message.updateMany({
        where: { id: message.id, deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.messageReaction.deleteMany({ where: { messageId: message.id } }),
    ]);
    this.events.messageChanged(audience, conversationId, message.id);
  }

  /** Sets this person's reaction (it replaces their earlier one). */
  async react(
    userId: string,
    conversationId: string,
    messageId: string,
    emoji: string,
  ): Promise<MessageView> {
    const { conversation, message, audience } = await this.target(
      userId,
      conversationId,
      messageId,
    );
    if (message.removedAt || message.deletedAt) {
      throw notEditable('You can’t react to this message.');
    }
    await this.canWrite(userId, conversation, new Date());
    await this.prisma.messageReaction.upsert({
      where: { messageId_userId: { messageId: message.id, userId } },
      create: { messageId: message.id, userId, emoji },
      update: { emoji, createdAt: new Date() },
    });
    this.events.messageChanged(audience, conversationId, message.id);
    // The sender hears it (grouped per message); never their own reaction.
    await this.notices.messageReacted({
      conversationId,
      messageId: message.id,
      reactorId: userId,
      emoji,
    });
    return this.reload(message.id, userId);
  }

  /** Takes this person's reaction away (nothing changes if there was none). */
  async unreact(userId: string, conversationId: string, messageId: string): Promise<void> {
    const { message, audience } = await this.target(userId, conversationId, messageId);
    const { count } = await this.prisma.messageReaction.deleteMany({
      where: { messageId: message.id, userId },
    });
    if (count > 0) this.events.messageChanged(audience, conversationId, message.id);
  }

  // Helpers

  private async target(userId: string, conversationId: string, messageId: string): Promise<Target> {
    const conversation = await this.messages.member(userId, conversationId);
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
    });
    if (!message) throw messageNotFound();
    return { conversation, message, audience: await this.messages.audience(userId, conversation) };
  }

  /** Only the sender, only while the message shows, only within the window. */
  private ownChange(
    message: MessageRow,
    userId: string,
    now: Date,
    windowMs: number,
    change: 'edit' | 'delete',
  ): void {
    if (message.senderId !== userId) {
      throw notEditable(
        change === 'edit'
          ? 'You can only edit your own messages.'
          : 'You can only delete your own messages for everyone.',
      );
    }
    if (message.removedAt || message.deletedAt) {
      throw notEditable('This message can’t be changed any more.');
    }
    if (now.getTime() - message.createdAt.getTime() > windowMs) {
      throw notEditable(
        change === 'edit'
          ? 'Messages can be edited for 15 minutes after sending.'
          : 'Messages can be deleted for everyone for 24 hours after sending.',
      );
    }
  }

  /**
   * The same rules as sending: not restricted, still partners (or an accepted request), no
   * block, an active account. `allowOwnRequest`: the request this person sent may wait.
   */
  private async canWrite(
    userId: string,
    conversation: ConversationRow,
    now: Date,
    options: { readonly allowOwnRequest?: boolean } = {},
  ): Promise<void> {
    const restriction = await this.cases.activeRestriction(userId, now);
    if (restriction) throw restricted(restriction.until);
    const reason = await this.messages.writeCheck(userId, conversation, now);
    if (!reason) return;
    const isOwnRequest = conversation.requesterId === userId && reason === 'requestPending';
    if (options.allowOwnRequest && isOwnRequest) return;
    throw reason === 'groupSuspended'
      ? notAllowed('This group is suspended. You can read it but not write in it.')
      : notAllowed();
  }

  private async reload(messageId: string, userId: string): Promise<MessageView> {
    const row = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!row) throw messageNotFound();
    return this.view(row, userId);
  }

  private async view(row: MessageRow, userId: string): Promise<MessageView> {
    const [view] = await messageViews(this.prisma, this.storage, [row], userId);
    if (!view) throw messageNotFound();
    return view;
  }
}
