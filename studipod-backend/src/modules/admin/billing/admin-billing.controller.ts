import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  ApiDataResponse,
  ApiErrorResponses,
  type DocumentedError,
} from '../../../common/swagger/api-docs';
import { requestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../authentication/admin/guards/admin-auth.guard';
import type { PermissionKey } from '../permissions/permission-catalogue';
import { AdminBillingEntitlementsService } from './admin-billing-entitlements.service';
import { AdminBillingPlansService } from './admin-billing-plans.service';
import { AdminBillingService } from './admin-billing.service';
import { AdminBillingTransactionsService } from './admin-billing-transactions.service';
import { ADMIN_BILLING_DOC_ERRORS as E } from './admin-billing.docs';
import {
  BillingCodeDto,
  BillingReasonDto,
  CreatePlanDto,
  GrantOverrideDto,
  OverridesQueryDto,
  RefundDto,
  ReorderPlansDto,
  SubscriptionsQueryDto,
  TransactionsQueryDto,
  UpdateBillingSettingsDto,
  UpdatePlanDto,
} from './dto/admin-billing.dto';
import {
  AdminPlanDoc,
  AdminPlanListDoc,
  BillingChallengeDoc,
  BillingChallengeStartDoc,
  BillingOverviewDoc,
  BillingSettingsDoc,
  EntitlementsMatrixDoc,
  OverridePageDoc,
  OverrideRowDoc,
  PaymentDetailDoc,
  SubscriptionDetailDoc,
  SubscriptionPageDoc,
  TransactionPageDoc,
  UserBillingDoc,
} from './dto/admin-billing.responses';

type Admin = AuthenticatedAdministrator;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const idParam = (name: string) => ApiParam({ name, example: EXAMPLE_ID });

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('billing.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

const change = (
  permission: PermissionKey,
  summary: string,
  description: string,
  ...errors: DocumentedError[]
) =>
  applyDecorators(
    RequirePermissions('billing.view', permission),
    ApiOperation({ summary, description: `${description} Audited.` }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation, ...errors),
  );

const CODE_ERRORS = [E.codeIncorrect, E.codeExpired, E.challengeExpired, E.accountLocked] as const;

/**
 * Sidebar › Billing: Overview, Plans & pricing, Subscriptions, Transactions, Entitlements and
 * Billing settings. Everyone pays in US dollars. Reading needs billing.view; changing plans
 * needs plans.manage; everything else needs billing.manage. Refunds need the emailed code.
 * Paid plans are changed only through Stripe (Checkout and the Customer Portal).
 */
@ApiTags('Admin billing')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/billing', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminBillingController {
  constructor(
    private readonly billing: AdminBillingService,
    private readonly plans: AdminBillingPlansService,
    private readonly transactions: AdminBillingTransactionsService,
    private readonly entitlements: AdminBillingEntitlementsService,
  ) {}

  // ─── Overview ──────────────────────────────────────────────────────────────────────────

  @Get('overview')
  @view(
    'Billing overview',
    'Monthly recurring revenue (yearly prices count a twelfth), subscriptions by status, this month’s revenue, refunds and failed payments, revenue for the last 12 months, the 5 newest transactions and whether Stripe is connected (never the keys).',
  )
  @ApiDataResponse(HttpStatus.OK, BillingOverviewDoc, 'The overview.')
  overview() {
    return this.billing.overview();
  }

  // ─── Plans & pricing ───────────────────────────────────────────────────────────────────

  @Get('plans')
  @view('Plans', 'Every plan in order, with prices, limits, Stripe ids and counts.')
  @ApiDataResponse(HttpStatus.OK, AdminPlanListDoc, 'The plans.')
  planList() {
    return this.plans.list();
  }

  @Put('plans/order')
  @HttpCode(HttpStatus.OK)
  @change('plans.manage', 'Reorder plans', 'Every plan once, in the new order.', E.invalidOrder)
  @ApiDataResponse(HttpStatus.OK, AdminPlanListDoc, 'The plans in the new order.')
  reorder(
    @CurrentAdministrator() admin: Admin,
    @Body() body: ReorderPlansDto,
    @Req() request: FastifyRequest,
  ) {
    return this.plans.reorder(admin, body.planIds, requestContext(request));
  }

  @Get('plans/:id')
  @idParam('id')
  @view('A plan', 'With its price history.', E.planNotFound)
  @ApiDataResponse(HttpStatus.OK, AdminPlanDoc, 'The plan.')
  plan(@Param('id') id: string) {
    return this.plans.detail(id);
  }

  @Post('plans')
  @change(
    'plans.manage',
    'Create a plan',
    'Added last, with its prices created in Stripe when Stripe is connected.',
    E.keyTaken,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminPlanDoc, 'The new plan.')
  createPlan(
    @CurrentAdministrator() admin: Admin,
    @Body() body: CreatePlanDto,
    @Req() request: FastifyRequest,
  ) {
    return this.plans.create(
      admin,
      {
        key: body.key,
        name: body.name,
        description: body.description ?? '',
        badge: body.badge ?? null,
        comingSoonLabel: body.comingSoonLabel ?? null,
        isVisible: body.isVisible ?? false,
        monthlyPriceCents: body.monthlyPriceCents ?? null,
        yearlyPriceCents: body.yearlyPriceCents ?? null,
        features: body.features ?? [],
        limits: body.limits,
        reason: body.reason,
      },
      requestContext(request),
    );
  }

  @Patch('plans/:id')
  @idParam('id')
  @change(
    'plans.manage',
    'Change a plan',
    'Content, limits, visibility or prices. A new price replaces the old one: the old one is archived in Stripe, people already paying it keep it and new checkouts use the new one. The Free plan has no prices, can’t be coming soon, and its partner requests are also the Matching weekly limit.',
    E.planNotFound,
    E.defaultPlan,
  )
  @ApiDataResponse(HttpStatus.OK, AdminPlanDoc, 'The plan.')
  updatePlan(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: UpdatePlanDto,
    @Req() request: FastifyRequest,
  ) {
    return this.plans.update(admin, id, body, requestContext(request));
  }

  // ─── Subscriptions ─────────────────────────────────────────────────────────────────────

  @Get('subscriptions')
  @view(
    'Subscriptions',
    'Newest first. Filter by status and plan; search matches the full name or email. `counts` gives each status with the same search.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, SubscriptionPageDoc, 'The page.')
  subscriptions(@Query() query: SubscriptionsQueryDto) {
    return this.billing.subscriptions(query);
  }

  @Get('subscriptions/:id')
  @idParam('id')
  @view('A subscription', 'With its timeline and invoices.', E.subscriptionNotFound)
  @ApiDataResponse(HttpStatus.OK, SubscriptionDetailDoc, 'The subscription.')
  subscription(@Param('id') id: string) {
    return this.billing.subscription(id);
  }

  @Post('subscriptions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @idParam('id')
  @change(
    'billing.manage',
    'Cancel at period end',
    'In Stripe: they keep the plan until the paid period ends, then move to Free.',
    E.subscriptionNotFound,
    E.invalidState,
    E.notConfigured,
    E.stripeFailed,
  )
  @ApiDataResponse(HttpStatus.OK, SubscriptionDetailDoc, 'The subscription.')
  cancel(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: BillingReasonDto,
    @Req() request: FastifyRequest,
  ) {
    return this.billing.setCancel(admin, id, true, body.reason, requestContext(request));
  }

  @Post('subscriptions/:id/resume')
  @HttpCode(HttpStatus.OK)
  @idParam('id')
  @change(
    'billing.manage',
    'Keep renewing',
    'Undoes a cancellation that hasn’t happened yet, in Stripe.',
    E.subscriptionNotFound,
    E.invalidState,
    E.notConfigured,
    E.stripeFailed,
  )
  @ApiDataResponse(HttpStatus.OK, SubscriptionDetailDoc, 'The subscription.')
  resume(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: BillingReasonDto,
    @Req() request: FastifyRequest,
  ) {
    return this.billing.setCancel(admin, id, false, body.reason, requestContext(request));
  }

  // ─── Transactions ──────────────────────────────────────────────────────────────────────

  @Get('transactions')
  @view(
    'Transactions',
    'Payments and refunds, newest first. Search matches the full name or email.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, TransactionPageDoc, 'The page.')
  transactionList(@Query() query: TransactionsQueryDto) {
    return this.transactions.list(query);
  }

  @Get('transactions/:paymentId')
  @idParam('paymentId')
  @view(
    'A payment',
    'With its invoice, card (brand and last 4 only) and refunds.',
    E.paymentNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, PaymentDetailDoc, 'The payment.')
  payment(@Param('paymentId') paymentId: string) {
    return this.transactions.detail(paymentId);
  }

  @Post('transactions/:paymentId/refund')
  @idParam('paymentId')
  @change(
    'billing.manage',
    'Start a refund',
    'Checks the amount, then emails the administrator a 6-digit code. Nothing is refunded until the code is confirmed.',
    E.paymentNotFound,
    E.refundTooLarge,
    E.invalidState,
    E.notConfigured,
    E.accountLocked,
  )
  @ApiDataResponse(HttpStatus.CREATED, BillingChallengeStartDoc, 'The code was sent.')
  refund(
    @CurrentAdministrator() admin: Admin,
    @Param('paymentId') paymentId: string,
    @Body() body: RefundDto,
    @Req() request: FastifyRequest,
  ) {
    return this.transactions.startRefund(admin, paymentId, body, requestContext(request));
  }

  @Post('challenges/:challengeId/confirm')
  @HttpCode(HttpStatus.OK)
  @idParam('challengeId')
  @change(
    'billing.manage',
    'Confirm a refund',
    'The right code makes the refund in Stripe. Five wrong codes sign the administrator out everywhere.',
    E.refundTooLarge,
    E.stripeFailed,
    ...CODE_ERRORS,
  )
  @ApiDataResponse(HttpStatus.OK, PaymentDetailDoc, 'The payment with the refund.')
  confirm(
    @CurrentAdministrator() admin: Admin,
    @Param('challengeId') challengeId: string,
    @Body() body: BillingCodeDto,
    @Req() request: FastifyRequest,
  ) {
    return this.transactions.confirm(admin, challengeId, body.code, requestContext(request));
  }

  @Post('challenges/:challengeId/resend')
  @HttpCode(HttpStatus.OK)
  @idParam('challengeId')
  @change(
    'billing.manage',
    'Send a new code',
    'Up to 3 times, a minute apart.',
    E.resendTooSoon,
    E.challengeExpired,
    E.accountLocked,
  )
  @ApiDataResponse(HttpStatus.OK, BillingChallengeDoc, 'A new code was sent.')
  resend(@CurrentAdministrator() admin: Admin, @Param('challengeId') challengeId: string) {
    return this.transactions.resend(admin, challengeId);
  }

  // ─── Entitlements ──────────────────────────────────────────────────────────────────────

  @Get('entitlements')
  @view('Plan limits', 'What each plan allows. Change limits through the plan.')
  @ApiDataResponse(HttpStatus.OK, EntitlementsMatrixDoc, 'The limits.')
  matrix() {
    return this.entitlements.matrix();
  }

  @Get('entitlements/overrides')
  @view(
    'Complimentary plans',
    'Plans given by the StudiPod team without payment, newest first.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, OverridePageDoc, 'The page.')
  overrides(@Query() query: OverridesQueryDto) {
    return this.entitlements.overrides(query);
  }

  @Post('entitlements/overrides')
  @change(
    'billing.manage',
    'Give a complimentary plan',
    'For a number of days, or until ended. Ends any other complimentary plan of theirs first. A paid subscription isn’t touched.',
    E.userNotFound,
    E.planNotFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.CREATED, OverrideRowDoc, 'The complimentary plan.')
  grant(
    @CurrentAdministrator() admin: Admin,
    @Body() body: GrantOverrideDto,
    @Req() request: FastifyRequest,
  ) {
    return this.entitlements.grant(admin, body, requestContext(request));
  }

  @Post('entitlements/overrides/:id/end')
  @HttpCode(HttpStatus.OK)
  @idParam('id')
  @change(
    'billing.manage',
    'End a complimentary plan',
    'Now. They move to their paid plan, or Free.',
    E.overrideNotFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, OverrideRowDoc, 'The ended plan.')
  endOverride(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: BillingReasonDto,
    @Req() request: FastifyRequest,
  ) {
    return this.entitlements.end(admin, id, body.reason, requestContext(request));
  }

  // ─── A user's plan ─────────────────────────────────────────────────────────────────────

  @Get('users/:userId')
  @idParam('userId')
  @view(
    'A user’s plan',
    'For Users › profile: their plan, how they have it, their subscription, complimentary plans and recent payments.',
    E.userNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, UserBillingDoc, 'Their billing.')
  user(@Param('userId') userId: string) {
    return this.entitlements.userBilling(userId);
  }

  // ─── Settings ──────────────────────────────────────────────────────────────────────────

  @Get('settings')
  @view(
    'Billing settings',
    'Currency (US dollars for everyone, fixed), free trial, grace period after a failed payment, statement descriptor, yearly prices and the billing email, with whether Stripe is connected (never the keys).',
  )
  @ApiDataResponse(HttpStatus.OK, BillingSettingsDoc, 'The settings.')
  settings() {
    return this.entitlements.settingsView();
  }

  @Patch('settings')
  @change('billing.manage', 'Change billing settings', 'Only the fields sent change.')
  @ApiDataResponse(HttpStatus.OK, BillingSettingsDoc, 'The settings.')
  saveSettings(
    @CurrentAdministrator() admin: Admin,
    @Body() body: UpdateBillingSettingsDto,
    @Req() request: FastifyRequest,
  ) {
    return this.entitlements.saveSettings(admin, body, requestContext(request));
  }
}
