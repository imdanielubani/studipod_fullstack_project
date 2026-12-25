import type { ConfigType } from '@nestjs/config';
import type { paymentConfig } from '../../config/payment.config';
import type { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../database/prisma/generated/client';
import { stripeTestSignature, type StripeGateway } from '../../integrations/stripe/stripe-gateway';
import type { BillingSync } from './billing-sync.service';
import { StripeWebhooks } from './stripe-webhooks.service';

const SECRET = 'whsec_test_only';
const T = 1_798_000_000;

function setup(secret: string | null = SECRET) {
  const rows = new Map<string, { processedAt: Date | null }>();
  const prisma = {
    billingWebhookEvent: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(rows.get(where.id) ?? null),
      ),
      create: jest.fn(({ data }: { data: { id: string } }) => {
        rows.set(data.id, { processedAt: null });
        return Promise.resolve(data);
      }),
      update: jest.fn(
        ({ where, data }: { where: { id: string }; data: { processedAt?: Date } }) => {
          const row = rows.get(where.id);
          if (row && data.processedAt) row.processedAt = data.processedAt;
          return Promise.resolve(row);
        },
      ),
    },
  };
  const sync = {
    applySubscription: jest.fn(() => Promise.resolve('applied')),
    applyInvoice: jest.fn(() => Promise.resolve()),
    applyRefund: jest.fn(() => Promise.resolve()),
    applyCharge: jest.fn(() => Promise.resolve()),
    linkCustomer: jest.fn(() => Promise.resolve()),
    linkPaymentIntent: jest.fn(() => Promise.resolve()),
  };
  const stripe = { isConfigured: () => true, retrieveSubscription: jest.fn() };
  const service = new StripeWebhooks(
    prisma as unknown as PrismaService,
    sync as unknown as BillingSync,
    stripe as unknown as StripeGateway,
    { stripeWebhookSecret: secret } as unknown as ConfigType<typeof paymentConfig>,
  );
  return { service, prisma, sync, rows };
}

const subscriptionEvent = (id: string) =>
  JSON.stringify({
    id,
    type: 'customer.subscription.updated',
    created: T,
    data: { object: { id: 'sub_1', status: 'active', items: { data: [] } } },
  });

const signed = (payload: string) => stripeTestSignature(payload, SECRET);

describe('StripeWebhooks', () => {
  it('applies a signed event once, and acknowledges a repeat without applying it', async () => {
    const { service, sync } = setup();
    const payload = subscriptionEvent('evt_1');
    await expect(service.receive(Buffer.from(payload), signed(payload))).resolves.toEqual({
      received: true,
      duplicate: false,
    });
    await expect(service.receive(Buffer.from(payload), signed(payload))).resolves.toEqual({
      received: true,
      duplicate: true,
    });
    expect(sync.applySubscription).toHaveBeenCalledTimes(1);
  });

  it('refuses a body that was changed after signing', async () => {
    const { service, sync } = setup();
    const payload = subscriptionEvent('evt_2');
    await expect(
      service.receive(Buffer.from(payload.replace('active', 'canceled')), signed(payload)),
    ).rejects.toMatchObject({ code: 'billing.webhook_signature' });
    expect(sync.applySubscription).not.toHaveBeenCalled();
  });

  it('answers 503 when the webhook secret is not set', async () => {
    const { service } = setup(null);
    const payload = subscriptionEvent('evt_3');
    await expect(service.receive(Buffer.from(payload), 'sig')).rejects.toMatchObject({
      code: 'billing.webhook_unconfigured',
    });
  });

  it('treats the same event arriving twice at once as a duplicate', async () => {
    const { service, prisma, sync } = setup();
    prisma.billingWebhookEvent.create.mockImplementationOnce(() =>
      Promise.reject(
        new Prisma.PrismaClientKnownRequestError('duplicate', {
          code: 'P2002',
          clientVersion: 'x',
        }),
      ),
    );
    const payload = subscriptionEvent('evt_4');
    await expect(service.receive(Buffer.from(payload), signed(payload))).resolves.toEqual({
      received: true,
      duplicate: true,
    });
    expect(sync.applySubscription).not.toHaveBeenCalled();
  });

  it('records a failure and rethrows it so Stripe sends the event again', async () => {
    const { service, sync, rows } = setup();
    sync.applySubscription.mockImplementationOnce(() => Promise.reject(new Error('database down')));
    const payload = subscriptionEvent('evt_5');
    await expect(service.receive(Buffer.from(payload), signed(payload))).rejects.toThrow(
      'database down',
    );
    expect(rows.get('evt_5')?.processedAt).toBeNull();
    await expect(service.receive(Buffer.from(payload), signed(payload))).resolves.toMatchObject({
      duplicate: false,
    });
  });
});
