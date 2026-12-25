import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { BILLING_DOC_ERRORS as E } from '../../modules/subscriptions/billing.docs';
import {
  CandidateInvoiceDoc,
  CandidateInvoicePageDoc,
  CheckoutSyncDoc,
  MyBillingDoc,
  PublicPlansDoc,
  RedirectDoc,
  WaitlistDoc,
} from '../../modules/subscriptions/dto/billing.responses';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { BillingService } from './billing.service';
import { BillingPageQueryDto, StartCheckoutDto } from './dto/billing.dto';

type Candidate = AuthenticatedCandidate;

/** Compare plans and the public Pricing page: no sign-in needed. */
@ApiTags('Billing')
@Controller({ path: 'billing', version: '1' })
export class BillingPublicController {
  constructor(private readonly billing: BillingService) {}

  @Get('plans')
  @ApiOperation({
    summary: 'Plans and prices',
    description:
      'Every visible plan in order, with its US dollar prices (cents), limits and feature bullets, and whether payments are set up. Everyone pays in US dollars, whatever their country. No token needed.',
  })
  @ApiDataResponse(HttpStatus.OK, PublicPlansDoc, 'The plans.')
  @ApiErrorResponses(E.rateLimited)
  plans() {
    return this.billing.publicPlans();
  }
}

/**
 * Webapp › Plan & billing: the plan in force and its usage, Stripe Checkout to subscribe, the
 * Stripe Customer Portal to manage cards and cancel, and invoices. Card details never reach
 * StudiPod. Every route needs the candidate access token.
 */
@ApiTags('Billing')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'billing', version: '1' })
@UseGuards(CandidateAuthGuard)
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('me')
  @ApiOperation({
    summary: 'My plan and usage',
    description:
      'The plan in force (Free, a paid subscription or a complimentary plan from the StudiPod team), the subscription, this week’s partner requests and study groups against the plan’s limits, and the video allowance (`tracked: false`: video calls aren’t counted yet).',
  })
  @ApiDataResponse(HttpStatus.OK, MyBillingDoc, 'The plan and usage.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  me(@CurrentCandidate() candidate: Candidate) {
    return this.billing.me(candidate.id);
  }

  @Post('checkout')
  @ApiOperation({
    summary: 'Start Stripe Checkout',
    description:
      'A Stripe Checkout link for the plan and interval; send the browser there. Stripe returns to /settings/plan-and-billing/checkout/success or /cancelled. The trial from Billing settings applies to a first subscription only.',
  })
  @ApiDataResponse(HttpStatus.CREATED, RedirectDoc, 'Where to send the browser.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.rateLimited,
    E.planNotFound,
    E.planNotForSale,
    E.alreadySubscribed,
    E.stripeFailed,
    E.notConfigured,
  )
  checkout(@CurrentCandidate() candidate: Candidate, @Body() body: StartCheckoutDto) {
    return this.billing.startCheckout(candidate.id, body.planKey, body.interval);
  }

  @Post('checkout/sessions/:sessionId/sync')
  @ApiParam({ name: 'sessionId', example: 'cs_test_a1b2c3' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm a checkout',
    description:
      'For the success page: reads the Checkout session and its subscription from Stripe and applies them now, then returns My plan with the session status.',
  })
  @ApiDataResponse(HttpStatus.OK, CheckoutSyncDoc, 'The plan after the checkout.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited, E.subscriptionNotFound, E.notConfigured)
  sync(@CurrentCandidate() candidate: Candidate, @Param('sessionId') sessionId: string) {
    return this.billing.syncCheckout(candidate.id, sessionId);
  }

  @Post('portal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Open the Stripe Customer Portal',
    description:
      'A Customer Portal link: saved cards, invoices to download, cancel or resume, monthly or yearly. Returns to /settings/plan-and-billing.',
  })
  @ApiDataResponse(HttpStatus.OK, RedirectDoc, 'Where to send the browser.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.rateLimited,
    E.noCustomer,
    E.stripeFailed,
    E.notConfigured,
  )
  portal(@CurrentCandidate() candidate: Candidate) {
    return this.billing.portal(candidate.id);
  }

  @Get('invoices')
  @ApiOperation({
    summary: 'My invoices',
    description: 'Newest first, with links to the Stripe-hosted invoice and its PDF.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateInvoicePageDoc, 'A page of invoices.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  invoices(@CurrentCandidate() candidate: Candidate, @Query() query: BillingPageQueryDto) {
    return this.billing.invoices(candidate.id, query.page, query.pageSize);
  }

  @Get('invoices/:id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'An invoice', description: 'One of the candidate’s invoices.' })
  @ApiDataResponse(HttpStatus.OK, CandidateInvoiceDoc, 'The invoice.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited, E.paymentNotFound)
  invoice(@CurrentCandidate() candidate: Candidate, @Param('id') id: string) {
    return this.billing.invoice(candidate.id, id);
  }

  @Post('plans/:key/waitlist')
  @ApiParam({ name: 'key', example: 'premium' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Join a plan’s waitlist',
    description: 'For a plan marked “coming soon”. Joining again changes nothing.',
  })
  @ApiDataResponse(HttpStatus.OK, WaitlistDoc, 'On the waitlist.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited, E.planNotFound, E.planNotForSale)
  waitlist(@CurrentCandidate() candidate: Candidate, @Param('key') key: string) {
    return this.billing.joinWaitlist(candidate.id, key);
  }
}
