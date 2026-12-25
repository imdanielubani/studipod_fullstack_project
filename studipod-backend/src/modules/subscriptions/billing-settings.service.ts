import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { paymentConfig } from '../../config/payment.config';
import { PrismaService } from '../../database/prisma.service';
import type { BillingSettings } from '../../database/prisma/generated/client';
import { StripeGateway } from '../../integrations/stripe/stripe-gateway';
import { BILLING_CURRENCY, STRIPE_WEBHOOK_PATH } from './billing.constants';

const ROW_ID = 1;

export interface BillingSettingsView {
  /** Always "usd": everyone pays in US dollars, whatever their country. */
  readonly currency: typeof BILLING_CURRENCY;
  readonly currencyFixed: true;
  readonly trialDays: number;
  readonly gracePeriodDays: number;
  readonly statementDescriptor: string;
  readonly showYearly: boolean;
  readonly supportEmail: string;
  readonly updatedAt: string | null;
}

export interface StripeStatusView {
  /** A secret key and a webhook signing secret are both set. */
  readonly connected: boolean;
  readonly mode: 'test' | 'live' | null;
  readonly secretKeySet: boolean;
  readonly webhookSecretSet: boolean;
  /** Paste into Stripe › Developers › Webhooks › Add endpoint. */
  readonly webhookUrl: string;
  /** The newest event Stripe sent, if any. */
  readonly lastEventAt: string | null;
}

export type BillingSettingsInput = Partial<
  Pick<
    BillingSettingsView,
    'trialDays' | 'gracePeriodDays' | 'statementDescriptor' | 'showYearly' | 'supportEmail'
  >
>;

/** The one billing settings row, created with its defaults the first time it is read. */
@Injectable()
export class BillingSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeGateway,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
    @Inject(paymentConfig.KEY) private readonly payment: ConfigType<typeof paymentConfig>,
  ) {}

  async row(): Promise<BillingSettings> {
    return this.prisma.billingSettings.upsert({
      where: { id: ROW_ID },
      create: { id: ROW_ID },
      update: {},
    });
  }

  async current(): Promise<BillingSettingsView> {
    return settingsView(await this.row());
  }

  /** Saves the fields given; returns the row before and after, for the audit log. */
  async save(
    input: BillingSettingsInput,
    administratorId: string,
  ): Promise<{ before: BillingSettingsView; after: BillingSettingsView }> {
    const before = await this.row();
    const after = await this.prisma.billingSettings.update({
      where: { id: ROW_ID },
      data: {
        ...(input.trialDays !== undefined ? { trialDays: input.trialDays } : {}),
        ...(input.gracePeriodDays !== undefined ? { gracePeriodDays: input.gracePeriodDays } : {}),
        ...(input.statementDescriptor !== undefined
          ? { statementDescriptor: input.statementDescriptor.trim().toUpperCase() }
          : {}),
        ...(input.showYearly !== undefined ? { showYearly: input.showYearly } : {}),
        ...(input.supportEmail !== undefined ? { supportEmail: input.supportEmail.trim() } : {}),
        updatedById: administratorId,
      },
    });
    return { before: settingsView(before), after: settingsView(after) };
  }

  /** Card payments work: a Stripe secret key is set. */
  paymentsEnabled(): boolean {
    return this.stripe.isConfigured();
  }

  async stripeStatus(): Promise<StripeStatusView> {
    const last = await this.prisma.billingWebhookEvent.findFirst({
      orderBy: { receivedAt: 'desc' },
      select: { receivedAt: true },
    });
    const secretKeySet = this.stripe.isConfigured();
    const webhookSecretSet = this.payment.stripeWebhookSecret.length > 0;
    return {
      connected: secretKeySet && webhookSecretSet,
      mode: this.stripe.mode(),
      secretKeySet,
      webhookSecretSet,
      webhookUrl: this.webhookUrl(),
      lastEventAt: last?.receivedAt.toISOString() ?? null,
    };
  }

  webhookUrl(): string {
    const base = this.app.publicUrl.replace(/\/+$/, '');
    return `${base}/${this.app.apiPrefix}/v${this.app.apiVersion}/${STRIPE_WEBHOOK_PATH}`;
  }
}

export function settingsView(row: BillingSettings): BillingSettingsView {
  return {
    currency: BILLING_CURRENCY,
    currencyFixed: true,
    trialDays: row.trialDays,
    gracePeriodDays: row.gracePeriodDays,
    statementDescriptor: row.statementDescriptor,
    showYearly: row.showYearly,
    supportEmail: row.supportEmail,
    updatedAt: row.updatedAt.toISOString(),
  };
}
