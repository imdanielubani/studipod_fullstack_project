import { HttpStatus, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, type SupportTicket } from '../../database/prisma/generated/client';
import { readUploadedFile } from '../../modules/file-storage/read-uploaded-file';
import {
  SCREENSHOT_RULES,
  screenshotType,
  STATUS_FROM_DB,
  TOPIC_FROM_DB,
  TOPIC_TO_DB,
  type SupportStatus,
  type SupportTopic,
} from '../../modules/support/support-tickets';
import type { CreateSupportTicketDto } from './dto/support.dto';
import { SCREENSHOT_FIELD, SUPPORT_ERROR_CODES, SUPPORT_RULES } from './support.constants';
import { SUPPORT_DOC_ERRORS as E } from './support.docs';

export interface SupportTicketView {
  readonly id: string;
  readonly number: number;
  readonly topic: SupportTopic;
  readonly subject: string;
  readonly status: SupportStatus;
  readonly hasScreenshot: boolean;
  readonly createdAt: string;
}

const fromDoc = (error: { status: number; code: string; message: string }) =>
  new ApiException({ status: error.status, code: error.code, message: error.message });

const notFound = () => fromDoc(E.notFound);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const screenshotMissing = () =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Send one image file in the "screenshot" field of a multipart/form-data request.',
    details: [{ field: SCREENSHOT_FIELD, issue: 'isRequired' }],
  });

function view(ticket: SupportTicket, hasScreenshot: boolean): SupportTicketView {
  return {
    id: ticket.id,
    number: ticket.number,
    topic: TOPIC_FROM_DB[ticket.topic],
    subject: ticket.subject,
    status: STATUS_FROM_DB[ticket.status],
    hasScreenshot,
    createdAt: ticket.createdAt.toISOString(),
  };
}

/** Tickets a candidate sends from Help › Contact support. */
@Injectable()
export class SupportTicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    input: CreateSupportTicketDto,
    userAgent: string | null,
  ): Promise<SupportTicketView> {
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId,
        topic: TOPIC_TO_DB[input.topic],
        subject: input.subject,
        message: input.message,
        relatedSession: input.relatedSession ? input.relatedSession : null,
        deviceDetails: input.includeDeviceDetails && userAgent ? userAgent.slice(0, 512) : null,
      },
    });
    return view(ticket, false);
  }

  async list(userId: string): Promise<SupportTicketView[]> {
    const tickets = await this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: SUPPORT_RULES.listLimit,
      include: { screenshot: { select: { ticketId: true } } },
    });
    return tickets.map((ticket) => view(ticket, ticket.screenshot !== null));
  }

  /**
   * Adds the optional screenshot, once, within 15 minutes of sending. Kept in the
   * database rather than the public bucket, as it may show private details.
   */
  async attachScreenshot(
    userId: string,
    ticketId: string,
    request: FastifyRequest,
    now = new Date(),
  ): Promise<SupportTicketView> {
    if (!UUID.test(ticketId)) throw notFound();
    const ticket = await this.prisma.supportTicket.findFirst({ where: { id: ticketId, userId } });
    if (!ticket) throw notFound();
    if (now.getTime() - ticket.createdAt.getTime() > SCREENSHOT_RULES.attachWindowMs) {
      throw fromDoc(E.screenshotNotAllowed);
    }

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

    try {
      await this.prisma.supportTicketScreenshot.create({
        data: { ticketId: ticket.id, contentType, data: new Uint8Array(upload.body) },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw fromDoc(E.screenshotNotAllowed);
      }
      throw error;
    }
    return view(ticket, true);
  }
}
