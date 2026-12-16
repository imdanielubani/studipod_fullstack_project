import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { RequestContext } from '../../../common/utils/request-context';
import { appConfig } from '../../../config/app.config';
import { PrismaService } from '../../../database/prisma.service';
import {
  CatalogueRequestStatus,
  CatalogueRequestType,
  CatalogueStatus,
  type CatalogueRequest,
  type Prisma,
} from '../../../database/prisma/generated/client';
import { applyRequestResult } from '../../catalogue/catalogue-request-apply';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { countryName } from '../../catalogue/countries';
import { EmailService } from '../../email/email.service';
import type { TemplateData } from '../../email/content/template-definition';
import type { EmailTemplateKey } from '../../email/content/template-registry';
import { EmailContentService } from '../../email/email-content.service';
import { NotificationEvents } from '../../notifications/notification-events.service';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { AdminCatalogueListsService } from './admin-catalogue-lists.service';
import { ADMIN_CATALOGUE_AUDIT as AUDIT, DECLINE_REASON_TEXT } from './admin-catalogue.constants';
import {
  catalogueInvalid,
  catalogueNotFound,
  requestAlreadyResolved,
} from './admin-catalogue.errors';
import type {
  AdminAddFromRequestDto,
  AdminDeclineRequestDto,
  AdminMatchRequestDto,
} from './dto/admin-catalogue.dto';

export interface AdminRequestView {
  id: string;
  type: 'exam' | 'profession';
  name: string;
  countryCode: string | null;
  countryName: string | null;
  /** Exams: the category it was asked under. */
  groupId: string | null;
  groupName: string | null;
  status: 'waiting' | 'added' | 'matched' | 'declined';
  askedCount: number;
  firstAskedAt: string;
  lastAskedAt: string;
  resolvedAt: string | null;
  resolvedBy: { id: string; name: string } | null;
  resultId: string | null;
  resultName: string | null;
  declineReason: string | null;
  declineMessage: string | null;
  details: string[];
}

type Actor = AuthenticatedAdministrator;
type Item = { id: string; name: string };
type Person = { email: string; firstName: string };

/** Most requests one list returns (busiest first). */
export const REQUEST_LIST_LIMIT = 200;
/** Candidates handled per batch when a request is resolved. */
const ASKER_BATCH = 100;
const STATUS_VIEW: Record<CatalogueRequestStatus, AdminRequestView['status']> = {
  PENDING: 'waiting',
  ADDED: 'added',
  MATCHED: 'matched',
  DECLINED: 'declined',
};
const WITH_VIEW = {
  resolvedBy: true,
  group: { select: { name: true } },
  askers: { orderBy: { askedAt: 'desc' }, take: 5, select: { details: true } },
} as const satisfies Prisma.CatalogueRequestInclude;

/**
 * Admin side of "Request it": add the item, match it to an existing one, or decline.
 * Each action claims the request first (only one admin can), then gives the item to the
 * candidates who asked and emails them in the background.
 */
@Injectable()
export class AdminCatalogueRequestsService {
  private readonly logger = new Logger(AdminCatalogueRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly lists: AdminCatalogueListsService,
    private readonly audit: AuditLogService,
    private readonly mailer: EmailService,
    private readonly content: EmailContentService,
    private readonly events: NotificationEvents,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
  ) {}

  async list(filter: 'waiting' | 'added' | 'declined'): Promise<AdminRequestView[]> {
    const statuses =
      filter === 'waiting'
        ? [CatalogueRequestStatus.PENDING]
        : filter === 'added'
          ? [CatalogueRequestStatus.ADDED, CatalogueRequestStatus.MATCHED]
          : [CatalogueRequestStatus.DECLINED];
    const rows = await this.prisma.catalogueRequest.findMany({
      where: { status: { in: statuses } },
      include: WITH_VIEW,
      orderBy:
        filter === 'waiting'
          ? [{ askedCount: 'desc' }, { lastAskedAt: 'desc' }]
          : [{ resolvedAt: 'desc' }],
      take: REQUEST_LIST_LIMIT,
    });
    return rows.map((r) => this.view(r));
  }

  async counts(): Promise<{
    waiting: number;
    added: number;
    declined: number;
    candidatesWaiting: number;
    oldestWaitingAt: string | null;
  }> {
    const [groups, waiting] = await Promise.all([
      this.prisma.catalogueRequest.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.catalogueRequest.aggregate({
        where: { status: CatalogueRequestStatus.PENDING },
        _sum: { askedCount: true },
        _min: { firstAskedAt: true },
      }),
    ]);
    const n = (s: CatalogueRequestStatus) => groups.find((g) => g.status === s)?._count._all ?? 0;
    return {
      waiting: n('PENDING'),
      added: n('ADDED') + n('MATCHED'),
      declined: n('DECLINED'),
      candidatesWaiting: waiting._sum.askedCount ?? 0,
      oldestWaitingAt: waiting._min.firstAskedAt?.toISOString() ?? null,
    };
  }

  /** Creates the exam (in a country) or profession (in a group) and closes the request. */
  async add(
    id: string,
    input: AdminAddFromRequestDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminRequestView> {
    const request = await this.waiting(id);
    const countryCode = input.countryCode ?? request.countryCode;
    if (request.type === CatalogueRequestType.EXAM && !countryCode) {
      throw catalogueInvalid('countryCode', 'required', 'Choose the exam’s country.');
    }
    if (request.type === CatalogueRequestType.PROFESSION && !input.groupId) {
      throw catalogueInvalid('groupId', 'required', 'Choose a group for the profession.');
    }
    await this.claim(id, {
      status: CatalogueRequestStatus.ADDED,
      resolvedAt: new Date(),
      resolvedById: actor.id,
    });
    let item: Item;
    try {
      item =
        request.type === CatalogueRequestType.EXAM
          ? await this.lists.createExam(
              {
                name: input.name,
                countryCode: countryCode as string,
                // Left out: the category it was asked under. Null: no category.
                groupId: input.groupId !== undefined ? input.groupId : request.groupId,
                live: true,
              },
              actor,
              context,
            )
          : await this.lists.createProfession(
              { name: input.name, groupId: input.groupId as string, popular: false },
              actor,
              context,
            );
    } catch (error: unknown) {
      // Nothing was added: put the request back in the queue.
      await this.prisma.catalogueRequest.updateMany({
        where: { id, status: CatalogueRequestStatus.ADDED, resultId: null },
        data: { status: CatalogueRequestStatus.PENDING, resolvedAt: null, resolvedById: null },
      });
      throw error;
    }
    const updated = await this.prisma.catalogueRequest.update({
      where: { id },
      data: { resultId: item.id, resultName: item.name },
      include: WITH_VIEW,
    });
    return this.resolved(updated, item, input.notify !== false, actor, context, AUDIT.requestAdded);
  }

  /** Points the request at an existing exam or profession (another name for it). */
  async match(
    id: string,
    input: AdminMatchRequestDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminRequestView> {
    const request = await this.waiting(id);
    const item = await this.liveItem(request.type, input.itemId);
    if (!item) {
      const kind = request.type === CatalogueRequestType.EXAM ? 'exam' : 'profession';
      throw catalogueInvalid('itemId', 'unknownItem', `Choose a live ${kind} from the list.`);
    }
    await this.claim(id, {
      status: CatalogueRequestStatus.MATCHED,
      resolvedAt: new Date(),
      resolvedById: actor.id,
      resultId: item.id,
      resultName: item.name,
    });
    const updated = await this.prisma.catalogueRequest.findUniqueOrThrow({
      where: { id },
      include: WITH_VIEW,
    });
    return this.resolved(
      updated,
      item,
      input.notify !== false,
      actor,
      context,
      AUDIT.requestMatched,
    );
  }

  async decline(
    id: string,
    input: AdminDeclineRequestDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminRequestView> {
    await this.waiting(id);
    const message = input.message?.trim() || null;
    const notify = input.notify !== false;
    await this.claim(id, {
      status: CatalogueRequestStatus.DECLINED,
      resolvedAt: new Date(),
      resolvedById: actor.id,
      declineReason: input.reason,
      declineMessage: message,
    });
    const updated = await this.prisma.catalogueRequest.findUniqueOrThrow({
      where: { id },
      include: WITH_VIEW,
    });
    await this.audit.record({
      action: AUDIT.requestDeclined,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: { requestId: id, name: updated.name, reason: input.reason, notified: notify },
    });
    if (notify) {
      const reason = DECLINE_REASON_TEXT[input.reason];
      this.inBackground(id, () =>
        this.forEachAsker(id, (asker) => {
          if (updated.type === CatalogueRequestType.EXAM) {
            void this.events.examRequestResolved(asker.userId, id, 'declined');
          }
          this.send('candidate.request-declined', asker, {
            asked: updated.name,
            reason,
            ...(message ? { message } : {}),
          });
          return Promise.resolve();
        }),
      );
    }
    return this.view(updated);
  }

  private async waiting(id: string): Promise<CatalogueRequest> {
    const request = await this.prisma.catalogueRequest.findUnique({ where: { id } });
    if (!request) throw catalogueNotFound('request');
    if (request.status !== CatalogueRequestStatus.PENDING) {
      throw requestAlreadyResolved(STATUS_VIEW[request.status]);
    }
    return request;
  }

  /** Moves the request out of the queue only if it is still waiting: one admin wins. */
  private async claim(
    id: string,
    data: Prisma.CatalogueRequestUncheckedUpdateManyInput,
  ): Promise<void> {
    const { count } = await this.prisma.catalogueRequest.updateMany({
      where: { id, status: CatalogueRequestStatus.PENDING },
      data,
    });
    if (count === 1) return;
    const now = await this.prisma.catalogueRequest.findUnique({ where: { id } });
    if (!now) throw catalogueNotFound('request');
    throw requestAlreadyResolved(STATUS_VIEW[now.status]);
  }

  private async liveItem(type: CatalogueRequestType, itemId: string): Promise<Item | null> {
    const found =
      type === CatalogueRequestType.EXAM
        ? await this.prisma.catalogueExam.findUnique({ where: { id: itemId } })
        : await this.prisma.catalogueProfession.findUnique({ where: { id: itemId } });
    return found && found.status === CatalogueStatus.LIVE
      ? { id: found.id, name: found.name }
      : null;
  }

  /** Audits, then gives the item to every asker and emails them in the background. */
  private async resolved(
    request: CatalogueRequest & Parameters<AdminCatalogueRequestsService['view']>[0],
    item: Item,
    notify: boolean,
    actor: Actor,
    context: RequestContext,
    action: string,
  ): Promise<AdminRequestView> {
    this.store.invalidate();
    await this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: {
        requestId: request.id,
        name: request.name,
        itemId: item.id,
        candidates: request.askedCount,
        notified: notify,
      },
    });
    const exam =
      request.type === CatalogueRequestType.EXAM
        ? await this.prisma.catalogueExam.findUnique({ where: { id: item.id } })
        : null;
    const result = {
      type: request.type,
      askedName: request.name,
      itemId: item.id,
      examCountry: exam?.countryCode ?? null,
    };
    const kind = request.type === CatalogueRequestType.EXAM ? 'exam' : 'profession';
    const matched = request.status === CatalogueRequestStatus.MATCHED;
    this.inBackground(request.id, () =>
      this.forEachAsker(request.id, async (asker) => {
        const given = await applyRequestResult(this.prisma, result, asker.userId);
        if (notify && kind === 'exam') {
          await this.events.examRequestResolved(asker.userId, request.id, 'added');
        }
        if (notify) {
          this.send(matched ? 'candidate.request-matched' : 'candidate.request-added', asker, {
            asked: request.name,
            added: item.name,
            where: kind === 'exam' ? 'your exams' : 'your profile',
            link: this.app.webappUrl,
            onProfile: given ? 'yes' : 'no',
          });
        }
      }),
    );
    return this.view(request);
  }

  /** Every candidate who asked, in batches; one candidate's failure doesn't stop the rest. */
  private async forEachAsker(
    requestId: string,
    handle: (asker: Person & { userId: string }) => Promise<void>,
  ): Promise<void> {
    let cursor: string | undefined;
    for (;;) {
      const batch = await this.prisma.catalogueRequestAsker.findMany({
        where: { requestId, ...(cursor ? { userId: { gt: cursor } } : {}) },
        orderBy: { userId: 'asc' },
        take: ASKER_BATCH,
        include: { user: { select: { email: true, firstName: true, status: true } } },
      });
      for (const { userId, user } of batch) {
        if (user.status !== 'ACTIVE') continue;
        await handle({ userId, email: user.email, firstName: user.firstName }).catch(
          (error: unknown) =>
            this.logger.error(
              `Request ${requestId}: candidate ${userId} not updated: ${String(error)}`,
            ),
        );
      }
      if (batch.length < ASKER_BATCH) return;
      cursor = batch[batch.length - 1]?.userId;
    }
  }

  private send(key: EmailTemplateKey, to: Person, data: TemplateData): void {
    this.content
      .compose(key, to.email, { firstName: to.firstName, ...data })
      .then((message) => this.mailer.sendInBackground(message))
      .catch((error: unknown) =>
        this.logger.error(`Request email could not be prepared: ${String(error)}`),
      );
  }

  private inBackground(requestId: string, work: () => Promise<void>): void {
    work().catch((error: unknown) =>
      this.logger.error(`Request ${requestId}: follow-up stopped: ${String(error)}`),
    );
  }

  private view(
    r: CatalogueRequest & {
      resolvedBy: { id: string; firstName: string; lastName: string } | null;
      group: { name: string } | null;
      askers: { details: string }[];
    },
  ): AdminRequestView {
    return {
      id: r.id,
      type: r.type === CatalogueRequestType.EXAM ? 'exam' : 'profession',
      name: r.name,
      countryCode: r.countryCode,
      countryName: r.countryCode ? countryName(r.countryCode) : null,
      groupId: r.groupId,
      groupName: r.group?.name ?? null,
      status: STATUS_VIEW[r.status],
      askedCount: r.askedCount,
      firstAskedAt: r.firstAskedAt.toISOString(),
      lastAskedAt: r.lastAskedAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
      resolvedBy: r.resolvedBy
        ? { id: r.resolvedBy.id, name: `${r.resolvedBy.firstName} ${r.resolvedBy.lastName}` }
        : null,
      resultId: r.resultId,
      resultName: r.resultName,
      declineReason: r.declineReason,
      declineMessage: r.declineMessage,
      details: r.askers.map((a) => a.details).filter((d) => d.length > 0),
    };
  }
}
