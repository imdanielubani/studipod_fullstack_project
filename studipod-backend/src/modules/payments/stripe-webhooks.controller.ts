import { Controller, Headers, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import { STRIPE_WEBHOOK_PATH } from '../subscriptions/billing.constants';
import { StripeWebhooks, type WebhookResult } from './stripe-webhooks.service';

/** The raw request body, kept for this route only (see captureRawBody in bootstrap.ts). */
export type RawBodyRequest = FastifyRequest & { rawBody?: Buffer };

/**
 * Where Stripe sends events: <APP_PUBLIC_URL>/api/v1/payments/stripe/webhook. Called by
 * Stripe, not by apps, so it is left out of the API docs and the rate limit; the signature
 * (STRIPE_WEBHOOK_SECRET) is what lets a request in.
 */
@ApiExcludeController()
@SkipThrottle()
@Controller({ path: STRIPE_WEBHOOK_PATH, version: '1' })
export class StripeWebhooksController {
  constructor(private readonly webhooks: StripeWebhooks) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  receive(
    @Req() request: RawBodyRequest,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<WebhookResult> {
    return this.webhooks.receive(request.rawBody, signature);
  }
}
