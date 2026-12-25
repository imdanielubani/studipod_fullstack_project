import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { RequestContext } from '../../../common/utils/request-context';
import { digestsMatch, generateNumericCode, hmacDigest } from '../../../common/utils/secure-token';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import type { BillingChallenge, Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { StripeGateway } from '../../../integrations/stripe/stripe-gateway';
import { isUuid } from '../../authentication/admin/account/uuid';
import { accountLocked } from '../../authentication/admin/admin-auth.errors';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { maskEmail } from '../../authentication/admin/admin-sign-in.service';
import { SignInLockoutService } from '../../authentication/admin/sign-in-lockout.service';
import { EmailContentService } from '../../email/email-content.service';
import { EmailService } from '../../email/email.service';
import { BillingNotices } from '../../payments/billing-notices.service';
import { BillingSync } from '../../payments/billing-sync.service';
import { refundFacts } from '../../payments/stripe-event-parsers';
import { formatUsd } from '../../subscriptions/billing-money';
import {
  BILLING_AUDIT as AUDIT,
  BILLING_RULES as RULES,
  PAYMENT_STATUSES,
} from '../../subscriptions/billing.constants';
import {
  invalidBillingState,
  paymentNotFound,
  paymentsNotSetUp,
  refundTooLarge,
  stripeFailed,
} from '../../subscriptions/billing.errors';
import {
  invoiceRowView,
  refundableCents,
  type InvoiceRowView,
} from '../../subscriptions/billing-views';
import { pageView, type Page } from '../../resources/resource-library';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  challengeExpired,
  codeExpired,
  codeIncorrect,
  resendTooSoon,
} from '../users/admin-users.errors';
import {
  PAYMENT_INCLUDE,
  describePayment,
  paymentRow,
  personSearch,
  refundRow,
  userRef,
  type TransactionRowView,
  type UserRefView,
} from './admin-billing.views';

const MS_PER_MINUTE = 60_000;
const REFUND_PURPOSE = 'refund';
export const REFUND_STATUSES = ['pending', 'succeeded', 'failed', 'canceled'] as const;

export interface ChallengeView {
  readonly challengeId: string;
  readonly maskedEmail: string;
  readonly codeExpiresAt: string;
  readonly resendAvailableAt: string;
}

export interface PaymentDetailView {
  readonly id: string;
  readonly user: UserRefView | null;
  readonly amountCents: number;
  readonly amountRefundedCents: number;
  readonly refundableCents: number;
  readonly currency: 'usd';
  readonly status: string;
  readonly failureMessage: string | null;
  readonly cardBrand: string | null;
  readonly cardLast4: string | null;
  readonly occurredAt: string;
  readonly stripePaymentIntentId: string | null;
  readonly invoice: InvoiceRowView | null;
  readonly subscriptionId: string | null;
  readonly planName: string | null;
  readonly description: string;
  readonly refunds: readonly {
    readonly id: string;
    readonly amountCents: number;
    readonly status: string;
    readonly reason: string | null;
    readonly administratorName: string | null;
    readonly createdAt: string;
  }[];
}

export interface TransactionQuery {
  readonly type?: 'payment' | 'refund' | 'all';
  readonly status?: string;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

/**
 * Billing › Transactions: payments and refunds, and refunding (full or part) through Stripe
 * after an emailed 6-digit code, as for other sensitive console actions. Audited.
 */
@Injectable()
export class AdminBillingTransactionsService {
  private readonly logger = new Logger(AdminBillingTransactionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly stripe: StripeGateway,
    private readonly sync: BillingSync,
    private readonly notices: BillingNotices,
    private readonly audit: AuditLogService,
    private readonly lockout: SignInLockoutService,
    private readonly mailer: EmailService,
    private readonly content: EmailContentService,
    @Inject(jwtConfig.KEY) private readonly jwt: ConfigType<typeof jwtConfig>,
  ) {}

  private photo = (key: string | null) => this.storage.publicUrlOrNull(key);

  async list(query: TransactionQuery): Promise<Page<TransactionRowView>> {
    const page = Math.max(query.page ?? 1, 1);
    const pageSize = Math.min(Math.max(query.pageSize ?? RULES.pageSize, 1), RULES.maxPageSize);
    const person = personSearch(query.search);
    const type = query.type ?? 'all';
    if (type === 'refund') {
      const where: Prisma.BillingRefundWhereInput = {
        ...(query.status && (REFUND_STATUSES as readonly string[]).includes(query.status)
          ? { status: query.status.toUpperCase() as never }
          : {}),
        ...(person ? { payment: { user: person } } : {}),
      };
      const [rows, total] = await Promise.all([
        this.prisma.billingRefund.findMany({
          where,
          include: { payment: { include: PAYMENT_INCLUDE } },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.billingRefund.count({ where }),
      ]);
      return pageView(
        rows.map((row) => refundRow(row, this.photo)),
        page,
        pageSize,
        total,
      );
    }
    const paymentWhere: Prisma.BillingPaymentWhereInput = {
      ...(query.status && (PAYMENT_STATUSES as readonly string[]).includes(query.status)
        ? { status: query.status.toUpperCase() as never }
        : {}),
      ...(person ? { user: person } : {}),
    };
    if (type === 'payment') {
      const [rows, total] = await Promise.all([
        this.prisma.billingPayment.findMany({
          where: paymentWhere,
          include: PAYMENT_INCLUDE,
          orderBy: { occurredAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.billingPayment.count({ where: paymentWhere }),
      ]);
      return pageView(
        rows.map((row) => paymentRow(row, this.photo)),
        page,
        pageSize,
        total,
      );
    }
    // Both: newest first across the two tables (the newest page × size of each is enough).
    const refundWhere: Prisma.BillingRefundWhereInput = person ? { payment: { user: person } } : {};
    const take = page * pageSize;
    const [payments, refunds, paymentTotal, refundTotal] = await Promise.all([
      this.prisma.billingPayment.findMany({
        where: paymentWhere,
        include: PAYMENT_INCLUDE,
        orderBy: { occurredAt: 'desc' },
        take,
      }),
      query.status
        ? Promise.resolve([])
        : this.prisma.billingRefund.findMany({
            where: refundWhere,
            include: { payment: { include: PAYMENT_INCLUDE } },
            orderBy: { createdAt: 'desc' },
            take,
          }),
      this.prisma.billingPayment.count({ where: paymentWhere }),
      query.status ? Promise.resolve(0) : this.prisma.billingRefund.count({ where: refundWhere }),
    ]);
    const merged = [
      ...payments.map((row) => paymentRow(row, this.photo)),
      ...refunds.map((row) => refundRow(row, this.photo)),
    ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    return pageView(
      merged.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      paymentTotal + refundTotal,
    );
  }

  async detail(paymentId: string): Promise<PaymentDetailView> {
    const payment = isUuid(paymentId)
      ? await this.prisma.billingPayment.findUnique({
          where: { id: paymentId },
          include: { ...PAYMENT_INCLUDE, refunds: { orderBy: { createdAt: 'desc' } } },
        })
      : null;
    if (!payment) throw paymentNotFound();
    const adminIds = [
      ...new Set(payment.refunds.map((r) => r.administratorId).filter((v): v is string => !!v)),
    ];
    const admins = adminIds.length
      ? await this.prisma.administrator.findMany({
          where: { id: { in: adminIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const nameOf = (id: string | null) => {
      const admin = admins.find((entry) => entry.id === id);
      return admin ? `${admin.firstName} ${admin.lastName}`.trim() : null;
    };
    const refundable =
      payment.status === 'SUCCEEDED' || payment.status === 'PARTIALLY_REFUNDED'
        ? refundableCents(payment, payment.refunds)
        : 0;
    return {
      id: payment.id,
      user: userRef(payment.user, this.photo),
      amountCents: payment.amountCents,
      amountRefundedCents: payment.amountRefundedCents,
      refundableCents: refundable,
      currency: 'usd',
      status: payment.status.toLowerCase(),
      failureMessage: payment.failureMessage,
      cardBrand: payment.cardBrand,
      cardLast4: payment.cardLast4,
      occurredAt: payment.occurredAt.toISOString(),
      stripePaymentIntentId: payment.stripePaymentIntentId,
      invoice: payment.invoice ? invoiceRowView(payment.invoice) : null,
      subscriptionId: payment.invoice?.subscription?.id ?? null,
      planName: payment.invoice?.subscription?.plan.name ?? null,
      description: describePayment(payment),
      refunds: payment.refunds.map((refund) => ({
        id: refund.id,
        amountCents: refund.amountCents,
        status: refund.status.toLowerCase(),
        reason: refund.reason,
        administratorName: nameOf(refund.administratorId),
        createdAt: refund.createdAt.toISOString(),
      })),
    };
  }

  /** Step 1: checks the refund and emails the administrator a code. */
  async startRefund(
    admin: AuthenticatedAdministrator,
    paymentId: string,
    input: { amountCents: number; reason: string },
    context: RequestContext,
  ): Promise<{ challenge: ChallengeView }> {
    if (!this.stripe.isConfigured()) throw paymentsNotSetUp();
    const detail = await this.detail(paymentId);
    if (detail.refundableCents <= 0) {
      throw invalidBillingState('There is nothing left to refund on this payment.');
    }
    if (input.amountCents > detail.refundableCents) throw refundTooLarge(detail.refundableCents);
    const phrase = `refund ${formatUsd(input.amountCents)} to ${detail.user?.fullName ?? 'a candidate'}`;
    const challenge = await this.startChallenge(
      admin,
      { paymentId, amountCents: input.amountCents, reason: input.reason.trim(), phrase },
      phrase,
      context,
    );
    return { challenge };
  }

  /** Step 2: the code is right, so the refund is made in Stripe and recorded. */
  async confirm(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<PaymentDetailView> {
    const challenge = await this.verify(admin, challengeId, code, context);
    const payload = challenge.payload as { paymentId: string; amountCents: number; reason: string };
    const detail = await this.detail(payload.paymentId);
    if (payload.amountCents > detail.refundableCents) throw refundTooLarge(detail.refundableCents);
    const payment = await this.prisma.billingPayment.findUniqueOrThrow({
      where: { id: payload.paymentId },
      include: { invoice: true },
    });
    let paymentIntentId = payment.stripePaymentIntentId;
    try {
      if (!paymentIntentId && payment.invoice) {
        paymentIntentId = await this.stripe.paymentIntentForInvoice(
          payment.invoice.stripeInvoiceId,
        );
      }
      if (!paymentIntentId) throw new Error('No Stripe payment for this invoice');
      const refund = refundFacts(
        await this.stripe.createRefund({
          paymentIntentId,
          amountCents: payload.amountCents,
          idempotencyKey: `refund-${challenge.id}`,
          userId: payment.userId,
        }),
      );
      if (!refund) throw new Error('Stripe returned no refund');
      if (!payment.stripePaymentIntentId) {
        await this.prisma.billingPayment.update({
          where: { id: payment.id },
          data: { stripePaymentIntentId: paymentIntentId },
        });
      }
      await this.sync.applyRefund(
        { ...refund, paymentIntentId },
        { administratorId: admin.id, reason: payload.reason },
      );
    } catch (error: unknown) {
      this.logger.error(
        `Refund on payment ${payment.id} failed: ${error instanceof Error ? error.message : error}`,
      );
      throw stripeFailed();
    }
    await this.audit.record({
      action: AUDIT.refunded,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        paymentId: payment.id,
        userId: payment.userId,
        amountCents: payload.amountCents,
        amount: formatUsd(payload.amountCents),
        reason: payload.reason,
      },
    });
    const name = await this.prisma.administrator.findUnique({
      where: { id: admin.id },
      select: { firstName: true, lastName: true },
    });
    await this.notices.refunded({
      paymentId: payment.id,
      amountCents: payload.amountCents,
      personName: detail.user?.fullName ?? 'a candidate',
      administratorName: name ? `${name.firstName} ${name.lastName}`.trim() : null,
    });
    return this.detail(payment.id);
  }

  async resend(admin: AuthenticatedAdministrator, challengeId: string): Promise<ChallengeView> {
    const challenge = await this.open(admin, challengeId);
    const now = new Date();
    if (challenge.resendAvailableAt > now) throw resendTooSoon(challenge.resendAvailableAt);
    if (challenge.resendCount >= RULES.maxResends) throw challengeExpired();
    const code = generateNumericCode(RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + RULES.resendCooldownMs);
    const { count } = await this.prisma.billingChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, resendCount: challenge.resendCount },
      data: {
        codeDigest: this.digest(challenge.id, code),
        codeExpiresAt,
        resendAvailableAt,
        resendCount: { increment: 1 },
      },
    });
    if (count === 0) throw resendTooSoon(resendAvailableAt);
    await this.sendCode(admin, code, phraseOf(challenge));
    return this.view(admin, { id: challenge.id, codeExpiresAt, resendAvailableAt });
  }

  private async startChallenge(
    admin: AuthenticatedAdministrator,
    payload: Prisma.InputJsonObject,
    phrase: string,
    context: RequestContext,
  ): Promise<ChallengeView> {
    const lockedUntil = await this.lockout.lockedUntil(admin.email);
    if (lockedUntil) throw accountLocked(lockedUntil);
    const now = new Date();
    const code = generateNumericCode(RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + RULES.resendCooldownMs);
    const challenge = await this.prisma.$transaction(async (tx) => {
      await tx.billingChallenge.updateMany({
        where: { administratorId: admin.id, consumedAt: null },
        data: { consumedAt: now },
      });
      const created = await tx.billingChallenge.create({
        data: {
          administratorId: admin.id,
          purpose: REFUND_PURPOSE,
          payload,
          codeDigest: 'pending',
          codeExpiresAt,
          resendAvailableAt,
          attemptsRemaining: RULES.maxCodeAttempts,
          expiresAt: new Date(now.getTime() + RULES.challengeTtlMs),
        },
      });
      return tx.billingChallenge.update({
        where: { id: created.id },
        data: { codeDigest: this.digest(created.id, code) },
      });
    });
    await this.sendCode(admin, code, phrase);
    await this.audit.recordSafely({
      action: AUDIT.refundCodeSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { purpose: REFUND_PURPOSE, paymentId: String(payload.paymentId) },
    });
    return this.view(admin, challenge);
  }

  private async verify(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<BillingChallenge> {
    const challenge = await this.open(admin, challengeId);
    const now = new Date();
    if (challenge.codeExpiresAt <= now) throw codeExpired();
    const rows = await this.prisma.$queryRaw<{ attempts_remaining: number }[]>`
      UPDATE billing_challenges
      SET attempts_remaining = attempts_remaining - 1, updated_at = now()
      WHERE id = ${challenge.id}::uuid AND consumed_at IS NULL AND attempts_remaining > 0
      RETURNING attempts_remaining`;
    const left = rows[0]?.attempts_remaining ?? null;
    if (left === null) throw challengeExpired();
    if (!digestsMatch(challenge.codeDigest, this.digest(challenge.id, code))) {
      await this.audit.recordSafely({
        action: AUDIT.refundCodeFailed,
        outcome: AuditOutcome.FAILURE,
        administratorId: admin.id,
        email: admin.email,
        context,
        metadata: { purpose: challenge.purpose, attemptsRemaining: left },
      });
      if (left > 0) throw codeIncorrect(left);
      const lockedUntil = await this.lockout.lockNow(admin.email);
      await this.prisma.adminSession.updateMany({
        where: { administratorId: admin.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'confirmation-code-locked' },
      });
      throw accountLocked(lockedUntil);
    }
    const { count } = await this.prisma.billingChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (count === 0) throw challengeExpired();
    return challenge;
  }

  private async open(admin: AuthenticatedAdministrator, challengeId: string) {
    const challenge = isUuid(challengeId)
      ? await this.prisma.billingChallenge.findUnique({ where: { id: challengeId } })
      : null;
    if (
      !challenge ||
      challenge.administratorId !== admin.id ||
      challenge.consumedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.attemptsRemaining <= 0
    ) {
      throw challengeExpired();
    }
    const lockedUntil = await this.lockout.lockedUntil(admin.email);
    if (lockedUntil) throw accountLocked(lockedUntil);
    return challenge;
  }

  private async sendCode(admin: AuthenticatedAdministrator, code: string, phrase: string) {
    const account = await this.prisma.administrator.findUnique({
      where: { id: admin.id },
      select: { firstName: true },
    });
    const message = await this.content.compose('staff.action-code', admin.email, {
      firstName: account?.firstName ?? 'there',
      code,
      action: phrase,
      minutes: String(RULES.codeTtlMs / MS_PER_MINUTE),
    });
    this.mailer.sendInBackground(message);
  }

  private view(
    admin: AuthenticatedAdministrator,
    challenge: Pick<BillingChallenge, 'id' | 'codeExpiresAt' | 'resendAvailableAt'>,
  ): ChallengeView {
    return {
      challengeId: challenge.id,
      maskedEmail: maskEmail(admin.email),
      codeExpiresAt: challenge.codeExpiresAt.toISOString(),
      resendAvailableAt: challenge.resendAvailableAt.toISOString(),
    };
  }

  private digest(challengeId: string, code: string): string {
    return hmacDigest(this.jwt.admin.refreshSecret, `billing-code:${challengeId}:${code}`);
  }
}

function phraseOf(challenge: BillingChallenge): string {
  const payload = challenge.payload as { phrase?: unknown } | null;
  return typeof payload?.phrase === 'string' ? payload.phrase : 'a refund';
}
