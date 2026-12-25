'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { Pill, TextButton } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';

import type { BillingMe, BillingUsage, PlanView } from '../api/contract';
import { formatInstant, formatUsd } from '../lib/billing';
import { planStatusOf, recommendedPlan, usageMeters, type UsageMeter } from '../lib/plan-view';
import { BillingCard, FeatureLine, FOCUS, Meter, checkoutHref } from './billing-ui';

type CurrentPlanProps = {
  me: BillingMe;
  /** Plans on sale, for "Upgrade" on Free (none yet: only Compare plans). */
  plans: readonly PlanView[];
  /** Opens Stripe's Customer Portal (cards, cancel, resume, yearly). */
  onPortal: () => void;
  isOpeningPortal: boolean;
};

function PlanName({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="text-h2 font-semibold text-fg">{name}</h2>
      {children}
    </div>
  );
}

/** Name and pills over a line, the main action at the end (under it on phones). */
function PlanRow({
  name,
  pills,
  line,
  action,
  footer,
}: {
  name: string;
  pills: ReactNode;
  line: string;
  action?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex gap-4 max-md:flex-col md:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <PlanName name={name}>{pills}</PlanName>
        <p className="text-body-sm text-fg-secondary md:text-body-md">{line}</p>
        {footer ? <div className="mt-3 max-md:order-last">{footer}</div> : null}
      </div>
      {action}
    </div>
  );
}

function PortalButton({
  icon,
  label,
  onClick,
  isBusy,
  variant = 'primary',
}: {
  icon: ShellIconName;
  label: string;
  onClick: () => void;
  isBusy: boolean;
  variant?: 'primary' | 'secondary';
}) {
  return (
    <Button
      variant={variant}
      size="md"
      onClick={onClick}
      isLoading={isBusy}
      className="gap-2 max-md:h-12 max-md:w-full"
    >
      {isBusy ? null : <ShellIcon name={icon} size={18} />}
      {label}
    </Button>
  );
}

/**
 * The first card: the plan in force from `GET /billing/me`. Free offers Compare plans and
 * Upgrade; a paid plan says when it renews, ends or needs a new card, and every change opens
 * Stripe's Customer Portal.
 */
export function CurrentPlanCard({ me, plans, onPortal, isOpeningPortal }: CurrentPlanProps) {
  const t = useTranslations('Billing.Current');
  const status = planStatusOf(me);
  const name = me.plan.name;
  const interval = me.subscription?.interval ?? 'month';
  const price = formatUsd(me.subscription?.amountCents ?? 0);
  const portalProps = { onClick: onPortal, isBusy: isOpeningPortal };

  switch (status.kind) {
    case 'free':
      return <FreePlanCard name={name} plans={plans} />;
    case 'complimentary':
      return (
        <BillingCard tone="plan">
          <PlanRow
            name={name}
            pills={
              <Pill tone="success" icon="check">
                {t('complimentary')}
              </Pill>
            }
            line={
              status.expiresAt
                ? t('complimentaryUntil', { date: formatInstant(status.expiresAt, 'long') })
                : t('complimentaryOpen')
            }
          />
        </BillingCard>
      );
    case 'pastDue':
      return (
        <BillingCard tone="danger">
          <PlanRow
            name={name}
            pills={
              <Pill tone="danger" icon="alert">
                {t('pastDue')}
              </Pill>
            }
            line={
              status.graceEndsAt
                ? t('pastDueLine', {
                    price: formatUsd(status.amountCents),
                    plan: name,
                    date: formatInstant(status.graceEndsAt, 'long'),
                  })
                : t('pastDueLineOpen', { price: formatUsd(status.amountCents), plan: name })
            }
            action={<PortalButton icon="card" label={t('updateCard')} {...portalProps} />}
          />
        </BillingCard>
      );
    case 'cancelling':
      return (
        <BillingCard tone="plan">
          <PlanRow
            name={name}
            pills={
              status.endsAt ? (
                <Pill tone="warning" icon="clock">
                  {t('endsOn', { date: formatInstant(status.endsAt, 'short') })}
                </Pill>
              ) : null
            }
            line={
              status.endsAt
                ? t('cancellingLine', { plan: name, date: formatInstant(status.endsAt, 'long') })
                : t('cancellingLineOpen', { plan: name })
            }
            action={<PortalButton icon="refresh" label={t('resume')} {...portalProps} />}
          />
        </BillingCard>
      );
    case 'incomplete':
      return (
        <BillingCard tone="plan">
          <PlanRow
            name={name}
            pills={
              <Pill tone="warning" icon="clock">
                {t('confirming')}
              </Pill>
            }
            line={t('incompleteLine')}
            action={
              me.hasCustomer ? (
                <PortalButton
                  icon="card"
                  label={t('manage')}
                  variant="secondary"
                  {...portalProps}
                />
              ) : null
            }
          />
        </BillingCard>
      );
    case 'active':
    case 'trialing': {
      const canSwitch =
        interval === 'month' && me.settings.showYearly && me.plan.prices.year !== null;
      const percent = me.plan.yearlySavingPercent;
      const date = status.kind === 'active' ? status.renewsAt : (status.trialEndsAt ?? null);
      let line: string;
      if (status.kind === 'trialing') {
        line = date
          ? t('trialLine', { date: formatInstant(date, 'long'), price, interval })
          : t('priceLineOpen', { price, interval });
      } else {
        line = date
          ? t('priceLine', { price, interval, date: formatInstant(date, 'long') })
          : t('priceLineOpen', { price, interval });
      }
      return (
        <BillingCard tone="plan">
          <PlanRow
            name={name}
            pills={
              <>
                <Pill tone="brand">{t('interval', { interval })}</Pill>
                <Pill tone="success" icon="check">
                  {status.kind === 'trialing' ? t('trialing') : t('active')}
                </Pill>
              </>
            }
            line={line}
            action={
              canSwitch ? (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={onPortal}
                  disabled={isOpeningPortal}
                  className="max-md:h-12 max-md:w-full"
                >
                  {percent ? t('switchToYearlySave', { percent }) : t('switchToYearly')}
                </Button>
              ) : null
            }
            footer={
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <TextButton onClick={onPortal} disabled={isOpeningPortal} className="text-body-md">
                  {t('manage')}
                </TextButton>
                <TextButton
                  tone="danger"
                  onClick={onPortal}
                  disabled={isOpeningPortal}
                  className="text-body-md"
                >
                  {t('cancel')}
                </TextButton>
              </div>
            }
          />
        </BillingCard>
      );
    }
  }
}

function FreePlanCard({ name, plans }: { name: string; plans: readonly PlanView[] }) {
  const t = useTranslations('Billing.Current');
  const upgrade = recommendedPlan(plans);
  return (
    <BillingCard>
      <div className="flex gap-4 max-md:flex-col md:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <PlanName name={name}>
            <Pill tone="neutral">{t('current')}</Pill>
          </PlanName>
          <p className="text-body-md text-fg-secondary">{t('freeLine', { price: formatUsd(0) })}</p>
        </div>
        <div className="flex gap-3 max-md:flex-col">
          <Link
            href={SHELL_ROUTES.plans}
            className={cn(
              buttonVariants({ variant: upgrade ? 'secondary' : 'primary', size: 'md' }),
              'max-md:h-12 max-md:w-full',
            )}
          >
            {t('compare')}
          </Link>
          {upgrade ? (
            <Link
              href={checkoutHref(upgrade.key)}
              className={cn(buttonVariants({ size: 'md' }), 'gap-2 max-md:h-12 max-md:w-full')}
            >
              <ShellIcon name="sparkle" size={18} />
              {t('upgrade', { plan: upgrade.name })}
            </Link>
          ) : null}
        </div>
      </div>
    </BillingCard>
  );
}

/** Plain words for one usage meter. Exported for the tests. */
export function useMeterText() {
  const t = useTranslations('Billing.Usage');
  return (meter: UsageMeter): { label: string; value: string; detail: string | null } => {
    const label = t(meter.id);
    switch (meter.kind) {
      case 'unlimited':
        return {
          label,
          value: t('unlimited'),
          detail:
            meter.id === 'partnerRequests'
              ? t('requestsSent', { used: meter.used })
              : t('minutesUsed', { used: meter.used }),
        };
      case 'notIncluded':
        return { label, value: t('notIncluded'), detail: t('groupsUpgrade') };
      case 'notTracked':
        return {
          label,
          value:
            meter.limit === null
              ? meter.fairUseHours === null
                ? t('unlimited')
                : t('videoUnlimitedFair', { hours: meter.fairUseHours })
              : t('videoAllowance', { limit: meter.limit }),
          detail: t('videoComing'),
        };
      case 'limited':
        return {
          label,
          value: t(`${meter.id}Used`, { used: meter.used, limit: meter.limit }),
          detail: null,
        };
    }
  };
}

/** Usage: partner requests this week, study groups, and the video allowance. */
export function UsageCard({ usage }: { usage: BillingUsage }) {
  const t = useTranslations('Billing.Usage');
  const text = useMeterText();
  const resets = formatInstant(usage.partnerRequests.resetsAt, 'weekday');
  return (
    <BillingCard title={t('title')} titleId="billing-usage">
      <ul className="flex flex-col gap-4">
        {usageMeters(usage).map((meter) => {
          const words = text(meter);
          const detail =
            meter.id === 'partnerRequests' && meter.kind === 'limited'
              ? t('requestsLeft', { left: Math.max(0, meter.limit - meter.used), date: resets })
              : words.detail;
          return (
            <li key={meter.id} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-body-md font-medium text-fg">{words.label}</p>
                {meter.kind === 'unlimited' ? (
                  <Pill tone="success" icon="check">
                    {words.value}
                  </Pill>
                ) : (
                  <p className="text-right text-body-sm text-fg-secondary md:text-body-md">
                    {words.value}
                  </p>
                )}
              </div>
              {meter.kind === 'limited' ? (
                <Meter used={meter.used} limit={meter.limit} label={words.label} />
              ) : null}
              {detail ? <p className="text-caption text-fg-secondary">{detail}</p> : null}
            </li>
          );
        })}
      </ul>
    </BillingCard>
  );
}

/** A plan that's coming soon ("Coming in 2027"): what it adds and Join the waitlist. */
export function ComingSoonCard({
  plan,
  isWaitlisted,
  onJoin,
  isJoining,
}: {
  plan: PlanView;
  isWaitlisted: boolean;
  onJoin: () => void;
  isJoining: boolean;
}) {
  const titleId = `billing-coming-${plan.key}`;
  return (
    <BillingCard
      tone="brand"
      titleId={titleId}
      title={
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {plan.name}
          {plan.comingSoonLabel ? (
            <span className="text-caption font-medium text-link">{plan.comingSoonLabel}</span>
          ) : null}
        </span>
      }
      subtitle={plan.description || undefined}
    >
      {plan.features.length > 0 ? (
        <ul className="flex flex-col gap-2.5">
          {plan.features.map((feature) => (
            <FeatureLine key={feature} icon="sparkle">
              {feature}
            </FeatureLine>
          ))}
        </ul>
      ) : null}
      <WaitlistButton isWaitlisted={isWaitlisted} onJoin={onJoin} isJoining={isJoining} />
    </BillingCard>
  );
}

export function WaitlistButton({
  isWaitlisted,
  onJoin,
  isJoining,
}: {
  isWaitlisted: boolean;
  onJoin: () => void;
  isJoining: boolean;
}) {
  const t = useTranslations('Billing.Waitlist');
  return isWaitlisted ? (
    <Button variant="secondary" size="md" fullWidth disabled className="gap-2 max-md:h-12">
      <ShellIcon name="check" size={16} />
      {t('joined')}
    </Button>
  ) : (
    <Button
      variant="secondary"
      size="md"
      fullWidth
      onClick={onJoin}
      isLoading={isJoining}
      className={cn('max-md:h-12', FOCUS)}
    >
      {t('join')}
    </Button>
  );
}
