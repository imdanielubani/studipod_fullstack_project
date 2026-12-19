import { HttpStatus, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, SupportTicketMessageKind } from '../../database/prisma/generated/client';
import { isUuid } from '../../modules/authentication/admin/account/uuid';
import { readUploadedFile } from '../../modules/file-storage/read-uploaded-file';
import {
  findTicketScreenshot,
  type StoredScreenshot,
} from '../../modules/support/support-screenshots';
import { SCREENSHOT_RULES, screenshotType } from '../../modules/support/support-tickets';
import { SCREENSHOT_FIELD, SUPPORT_ERROR_CODES } from './support.constants';
import { SUPPORT_DOC_ERRORS as E } from './support.docs';
import {
  SupportTicketsService,
  supportNotFound,
  type SupportTicketDetailView,
  type SupportTicketView,
} from './support-tickets.service';
import { CANDIDATE_TICKET_SELECT, ticketView } from './support-views';

const fromDoc = (error: { status: number; code: string; message: string }) =>
  new ApiException({ status: error.status, code: error.code, message: error.message });

const screenshotMissing = () =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Send one image file in the "screenshot" field of a multipart/form-data request.',
    details: [{ field: SCREENSHOT_FIELD, issue: 'isRequired' }],
  });

const isDuplicate = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/**
 * Screenshots candidates add to a ticket just sent or to a reply just sent: JPG or PNG up
 * to 5 MB, once, within 15 minutes. Kept in the database rather than the public bucket, as
 * they may show private details, and read back only by their candidate and support.
 */
@Injectable()
export class SupportScreenshotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: SupportTicketsService,
  ) {}

  async attachToTicket(
    userId: string,
    ticketId: string,
    request: FastifyRequest,
    now = new Date(),
  ): Promise<SupportTicketView> {
    if (!isUuid(ticketId)) throw supportNotFound();
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, userId },
      select: CANDIDATE_TICKET_SELECT,
    });
    if (!ticket) throw supportNotFound();
    this.checkWindow(ticket.createdAt, now);
    const upload = await this.readScreenshot(request);
    try {
      await this.prisma.supportTicketScreenshot.create({
        data: { ticketId: ticket.id, ...upload },
      });
    } catch (error: unknown) {
      if (isDuplicate(error)) throw fromDoc(E.screenshotNotAllowed);
      throw error;
    }
    return ticketView(ticket, true);
  }

  async attachToReply(
    userId: string,
    ticketId: string,
    messageId: string,
    request: FastifyRequest,
    now = new Date(),
  ): Promise<SupportTicketDetailView> {
    if (!isUuid(ticketId) || !isUuid(messageId)) throw supportNotFound();
    const message = await this.prisma.supportTicketMessage.findFirst({
      where: { id: messageId, ticketId, ticket: { userId } },
      select: { id: true, kind: true, createdAt: true },
    });
    if (!message) throw supportNotFound();
    if (message.kind !== SupportTicketMessageKind.CANDIDATE) {
      throw fromDoc(E.screenshotNotAllowed);
    }
    this.checkWindow(message.createdAt, now);
    const upload = await this.readScreenshot(request);
    try {
      await this.prisma.supportTicketMessageScreenshot.create({
        data: { messageId: message.id, ...upload },
      });
    } catch (error: unknown) {
      if (isDuplicate(error)) throw fromDoc(E.screenshotNotAllowed);
      throw error;
    }
    return this.tickets.detail(userId, ticketId, now);
  }

  /** A screenshot on one of the candidate's own tickets. */
  async read(userId: string, ticketId: string, messageId: string): Promise<StoredScreenshot> {
    if (!isUuid(ticketId) || !isUuid(messageId)) throw supportNotFound();
    const found = await findTicketScreenshot(this.prisma, ticketId, messageId, userId);
    if (!found) throw supportNotFound();
    return found;
  }

  private checkWindow(sentAt: Date, now: Date): void {
    if (now.getTime() - sentAt.getTime() > SCREENSHOT_RULES.attachWindowMs) {
      throw fromDoc(E.screenshotNotAllowed);
    }
  }

  private async readScreenshot(
    request: FastifyRequest,
  ): Promise<{ contentType: string; data: Uint8Array<ArrayBuffer> }> {
    const upload = await readUploadedFile(request, SCREENSHOT_FIELD, SCREENSHOT_RULES.maxBytes);
    if (upload.kind === 'too-large') {
      throw new ApiException({
        status: E.screenshotTooLarge.status,
        code: SUPPORT_ERROR_CODES.screenshotTooLarge,
        message: E.screenshotTooLarge.message,
        meta: { maxBytes: SCREENSHOT_RULES.maxBytes },
      });
    }
    if (upload.kind === 'missing') throw screenshotMissing();
    const contentType = screenshotType(upload.body);
    if (!contentType) throw fromDoc(E.screenshotUnsupported);
    return { contentType, data: new Uint8Array(upload.body) };
  }
}
