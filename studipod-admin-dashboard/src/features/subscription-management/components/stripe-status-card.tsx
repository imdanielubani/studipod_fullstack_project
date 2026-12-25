'use client';

import { CircleCheck, CircleDashed } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import { STRIPE_ENV_NAMES, STRIPE_WEBHOOK_EVENTS, type StripeStatus } from '../api/contract';
import { formatDateTime } from '../lib/format';
import { CopyButton, Facts, SettingsCard } from './billing-ui';

function EnvLine({ name, isSet }: { name: string; isSet: boolean }) {
  const Icon = isSet ? CircleCheck : CircleDashed;
  return (
    <li className="flex items-center justify-between gap-3">
      <code className="truncate rounded bg-canvas px-1.5 py-0.5 font-mono text-caption text-fg">
        {name}
      </code>
      <span
        className={cn(
          'flex shrink-0 items-center gap-1.5 text-caption font-medium',
          isSet ? 'text-success-fg' : 'text-fg-secondary',
        )}
      >
        <Icon aria-hidden className={cn('size-4', isSet ? 'text-icon-success' : 'text-icon')} />
        {isSet ? 'Added' : 'Missing'}
      </span>
    </li>
  );
}

/**
 * Whether the server can reach Stripe: test or live, the two server settings it needs and
 * when the last Stripe event arrived. With `showWebhookSetup` it also says how to add the
 * webhook endpoint in Stripe (the address to paste and the events to tick).
 */
export function StripeStatusCard({
  stripe,
  index = 0,
  showWebhookSetup = false,
}: {
  stripe: StripeStatus;
  index?: number;
  showWebhookSetup?: boolean;
}) {
  const mode = stripe.mode === 'live' ? 'Live mode' : stripe.mode === 'test' ? 'Test mode' : null;
  return (
    <SettingsCard
      index={index}
      title="Stripe"
      subtitle={
        stripe.connected
          ? 'Payments, subscriptions and refunds go through Stripe.'
          : 'Not connected yet: candidates can’t pay until the server has both Stripe settings.'
      }
      action={
        <div className="flex flex-wrap gap-2">
          <Badge tone={stripe.connected ? 'success' : 'warning'} showDot>
            {stripe.connected ? 'Connected' : 'Not connected'}
          </Badge>
          {mode ? <Badge tone={stripe.mode === 'live' ? 'brand' : 'neutral'}>{mode}</Badge> : null}
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        <p className="text-caption text-fg-secondary">
          Server settings (added by whoever runs the server, never in the console)
        </p>
        <ul className="flex flex-col gap-2">
          <EnvLine name={STRIPE_ENV_NAMES.secretKey} isSet={stripe.secretKeySet} />
          <EnvLine name={STRIPE_ENV_NAMES.webhookSecret} isSet={stripe.webhookSecretSet} />
        </ul>
      </div>
      <Facts
        rows={[
          {
            label: 'Last Stripe event',
            value: stripe.lastEventAt ? formatDateTime(stripe.lastEventAt) : 'None received yet',
          },
        ]}
      />
      {showWebhookSetup ? <WebhookSetup url={stripe.webhookUrl} /> : null}
    </SettingsCard>
  );
}

function WebhookSetup({ url }: { url: string }) {
  return (
    <div className="flex flex-col gap-4 border-t border-line pt-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-body-md font-semibold text-fg">Webhook endpoint</h3>
        <p className="text-body-sm text-fg-secondary">
          In Stripe, open Developers, then Webhooks, and add an endpoint with this address. Stripe
          shows a signing secret afterwards: that is {STRIPE_ENV_NAMES.webhookSecret}.
        </p>
        <div className="flex min-w-0 items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md border border-line bg-canvas px-3 py-2 font-mono text-caption text-fg">
            {url}
          </code>
          <CopyButton value={url} label="Copy the webhook address" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-body-md font-semibold text-fg">Events to select</h3>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {STRIPE_WEBHOOK_EVENTS.map((event) => (
            <li key={event}>
              <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-caption text-fg">
                {event}
              </code>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
