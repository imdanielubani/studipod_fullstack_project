import { Module } from '@nestjs/common';
import { StripeClientGateway, StripeGateway } from './stripe-gateway';

/** Stripe: Checkout, the Customer Portal, products and prices, refunds (StripeGateway). */
@Module({
  providers: [{ provide: StripeGateway, useClass: StripeClientGateway }],
  exports: [StripeGateway],
})
export class StripeModule {}
