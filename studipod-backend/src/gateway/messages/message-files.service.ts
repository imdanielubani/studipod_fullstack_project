import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { FastifyRequest } from 'fastify';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { processMessageAttachment } from '../../modules/file-storage/message-attachment';
import { readMessageUpload } from '../../modules/file-storage/read-message-upload';
import { MESSAGING_RULES as RULES } from '../../modules/messaging/messaging.constants';
import type { MessageView } from './message-views';
import {
  fileMissing,
  filesUnavailable,
  fileTooLarge,
  fileUnsupported,
  invalidField,
} from './messages.errors';
import { MessagesService } from './messages.service';

/**
 * Sending a file in Messages: one JPG, PNG or WebP photo or PDF of up to 50 MB, with an
 * optional caption and reply. The type is read from the contents; photos are re-saved
 * upright without camera details or location. Stored in the private bucket; both people
 * open it through short-lived signed links.
 */
@Injectable()
export class MessageFilesService {
  constructor(
    private readonly messages: MessagesService,
    private readonly storage: ObjectStorage,
  ) {}

  async send(
    userId: string,
    conversationId: string,
    request: FastifyRequest,
  ): Promise<MessageView> {
    if (!this.storage.isPrivateConfigured()) throw filesUnavailable();
    // Cheap checks first: no file is read or decoded for a conversation they can't write in.
    await this.messages.checkCanSendFile(userId, conversationId);
    const upload = await readMessageUpload(request, RULES.attachments.maxBytes);
    if (upload.kind === 'too-large') throw fileTooLarge(RULES.attachments.maxBytes);
    if (upload.kind === 'missing') throw fileMissing();
    const replyToId = upload.fields.replyToId || undefined;
    if (replyToId !== undefined && !isUUID(replyToId)) {
      throw invalidField('replyToId', 'isUuid', 'You can’t reply to this message.');
    }
    const file = await processMessageAttachment(upload.body);
    if (!file) throw fileUnsupported();
    return this.messages.send(userId, conversationId, upload.fields.text ?? '', replyToId, {
      file,
      fileName: upload.fileName,
    });
  }
}
