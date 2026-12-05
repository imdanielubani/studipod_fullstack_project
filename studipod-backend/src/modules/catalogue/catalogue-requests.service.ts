import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../database/prisma.service';
import {
  CatalogueRequestStatus,
  CatalogueRequestType,
  Prisma,
} from '../../database/prisma/generated/client';
import { applyRequestResult } from './catalogue-request-apply';

export interface CandidateAsk {
  readonly type: CatalogueRequestType;
  readonly name: string;
  /** Exams only. */
  readonly countryCode?: string | null;
  readonly details?: string;
  /** Exams only: the category (profession group id) it was asked under. */
  readonly groupId?: string | null;
}

const UNIQUE_VIOLATION = 'P2002';
/** Open requests one candidate can have waiting at a time. */
export const MAX_WAITING_ASKS = 20;

export const CATALOGUE_REQUEST_LIMIT = 'CATALOGUE_REQUEST_LIMIT';
export const catalogueRequestLimit = (): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CATALOGUE_REQUEST_LIMIT,
    message: `You have ${MAX_WAITING_ASKS} requests waiting. We’ll email you as we deal with them.`,
    meta: { limit: MAX_WAITING_ASKS },
  });

/** One request per thing asked for: type, country (exams) and the name without case or extra spaces. */
export function requestGroupKey(
  type: CatalogueRequestType,
  name: string,
  countryCode?: string | null,
): string {
  const normalised = name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-GB');
  return `${type}|${countryCode ?? ''}|${normalised}`.slice(0, 200);
}

type Outcome = {
  apply: { requestType: CatalogueRequestType; name: string; itemId: string } | null;
};

/** "Request it" from onboarding: grouped requests, each candidate counted once. */
@Injectable()
export class CatalogueRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async ask(userId: string, ask: CandidateAsk): Promise<void> {
    let outcome: Outcome;
    try {
      outcome = await this.record(userId, ask);
    } catch (error: unknown) {
      // Two first asks at once: the other created the request; count this one against it.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        outcome = await this.record(userId, ask);
      } else throw error;
    }
    // Already added or matched: the candidate gets the item straight away.
    if (outcome.apply) {
      const exam =
        outcome.apply.requestType === CatalogueRequestType.EXAM
          ? await this.prisma.catalogueExam.findUnique({ where: { id: outcome.apply.itemId } })
          : null;
      await applyRequestResult(
        this.prisma,
        {
          type: outcome.apply.requestType,
          askedName: outcome.apply.name,
          itemId: outcome.apply.itemId,
          examCountry: exam?.countryCode ?? null,
        },
        userId,
      );
    }
  }

  private async record(userId: string, ask: CandidateAsk): Promise<Outcome> {
    const now = new Date();
    const name = ask.name.trim().replace(/\s+/g, ' ');
    const groupKey = requestGroupKey(ask.type, name, ask.countryCode);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.catalogueRequest.findUnique({ where: { groupKey } });
      const already = existing
        ? await tx.catalogueRequestAsker.findUnique({
            where: { requestId_userId: { requestId: existing.id, userId } },
          })
        : null;
      if (existing && already) {
        if (existing.status === CatalogueRequestStatus.PENDING) {
          await tx.catalogueRequest.update({
            where: { id: existing.id },
            data: { lastAskedAt: now },
          });
        }
        return { apply: null };
      }
      const waiting = await tx.catalogueRequestAsker.count({
        where: { userId, request: { status: CatalogueRequestStatus.PENDING } },
      });
      if (waiting >= MAX_WAITING_ASKS) throw catalogueRequestLimit();

      const request =
        existing ??
        (await tx.catalogueRequest.create({
          data: {
            type: ask.type,
            name,
            groupKey,
            countryCode: ask.countryCode ?? null,
            groupId: ask.groupId ?? null,
            firstAskedAt: now,
            lastAskedAt: now,
          },
        }));
      await tx.catalogueRequestAsker.create({
        data: { requestId: request.id, userId, details: (ask.details ?? '').trim().slice(0, 500) },
      });
      const resolved =
        request.status === CatalogueRequestStatus.ADDED ||
        request.status === CatalogueRequestStatus.MATCHED;
      if (resolved && request.resultId) {
        return {
          apply: { requestType: request.type, name: request.name, itemId: request.resultId },
        };
      }
      // A declined request that someone asks for again goes back to the queue.
      const reopen = request.status === CatalogueRequestStatus.DECLINED;
      await tx.catalogueRequest.update({
        where: { id: request.id },
        data: {
          askedCount: { increment: 1 },
          lastAskedAt: now,
          // The first category given sticks; a later asker can fill one that is missing.
          ...(!request.groupId && ask.groupId ? { groupId: ask.groupId } : {}),
          ...(reopen
            ? {
                status: CatalogueRequestStatus.PENDING,
                resolvedAt: null,
                resolvedById: null,
                declineReason: null,
                declineMessage: null,
              }
            : {}),
        },
      });
      return { apply: null };
    });
  }
}
