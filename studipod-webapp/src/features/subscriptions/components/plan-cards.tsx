'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { Pill, TextButton } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import {
  ANNUAL_SAVING,
  FAIR_USE_HOURS,
  FREE_LIMITS,
  PLUS_PRICE,
  PREMIUM_GROUP_SIZE,
  PREMIUM_YEAR,
  formatDay,
  formatMoney,
  nextMonday,
  nextMonthStart,
  toDay,
} from '../lib/billing';
import {
  SAMPLE_USAGE,
  graceEnds,
  lastDayOfPlus,
  retryDay,
  type Subscription,
} from '../lib/billing-store';
import { BillingCard, FOCUS, FeatureLine, Meter } from './billing-ui';

/** The sample session that would run out of Free minutes (design: today, 19:00, 60 minutes). */
export const SAMPLE_SESSION = { partner: 'Sarah Kelly', time: '19:00', minutes: 60 } as const;

type CurrentPlanProps = {
  subscription: Subscription | null;
  onSwitchToAnnual: () => void;
  onKeepMonthly: () => void;
  onCancel: () => void;
  onResume: () => void;
  onUpdateCard: () => void;
  isBusy: boolean;
};

/** The first card: Free with Compare plans and Upgrade to Plus, or Plus and how it's paid. */
export function CurrentPlanCard(props: CurrentPlanProps) {
  return props.subscription ? (
    <PlusPlanCard {...props} subscription={props.subscription} />
  ) : (
    <FreePlanCard />
  );
}

function PlanName({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="text-h2 font-semibold text-fg">{name}</h2>
      {children}
    </div>
  );
}

function FreePlanCard() {
  const t = useTranslations('Billing.Free');
  const features = [
    t('minutes', { count: FREE_LIMITS.videoMinutes }),
    t('requests', { count: FREE_LIMITS.partnerRequests }),
    t('unlimited'),
  ];
  return (
    <BillingCard className="max-md:gap-4">
      <div className="flex gap-4 max-md:flex-col md:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <PlanName name={t('name')}>
            <Pill tone="neutral">{t('current')}</Pill>
          </PlanName>
          <p className="text-body-md text-fg-secondary max-md:hidden">{t('price')}</p>
          <p className="text-body-sm text-fg-secondary md:hidden">
            {t('phonePrice', {
              minutes: FREE_LIMITS.videoMinutes,
              requests: FREE_LIMITS.partnerRequests,
            })}
          </p>
        </div>
        <div className="flex gap-3 max-md:flex-col">
          <Link
            href={SHELL_ROUTES.plans}
            className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'max-md:hidden')}
          >
            {t('compare')}
          </Link>
          <Link
            href={SHELL_ROUTES.checkout}
            className={cn(buttonVariants({ size: 'md' }), 'gap-2 max-md:h-12 max-md:w-full')}
          >
            <ShellIcon name="sparkle" size={18} />
            {t('upgrade')}
          </Link>
          <Link
            href={SHELL_ROUTES.plans}
            className={cn(
              'self-start rounded-sm text-body-md font-medium text-link md:hidden',
              FOCUS,
            )}
          >
            {t('compare')}
          </Link>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-6 gap-y-2 max-md:hidden">
        {features.map((feature) => (
          <FeatureLine key={feature}>{feature}</FeatureLine>
        ))}
      </ul>
    </BillingCard>
  );
}

function PlusPlanCard({
  subscription,
  onSwitchToAnnual,
  onKeepMonthly,
  onCancel,
  onResume,
  onUpdateCard,
  isBusy,
}: CurrentPlanProps & { subscription: Subscription }) {
  const t = useTranslations('Billing.Plus');
  const renews = formatDay(subscription.renewsOn || toDay(new Date()), 'long');
  const renewsShort = formatDay(subscription.renewsOn || toDay(new Date()), 'short');
  const price = formatMoney(PLUS_PRICE[subscription.period]);
  const isMonthly = subscription.period === 'monthly';
  const periodPill = <Pill tone="brand">{isMonthly ? t('monthly') : t('annual')}</Pill>;

  if (subscription.source === 'granted') {
    return (
      <BillingCard tone="plan">
        <div className="flex flex-col gap-1">
          <PlanName name={t('name')}>
            <Pill tone="success" icon="check">
              {t('active')}
            </Pill>
          </PlanName>
          <p className="text-body-md text-fg-secondary">{t('granted')}</p>
        </div>
      </BillingCard>
    );
  }

  if (subscription.status === 'pastDue') {
    return (
      <BillingCard tone="danger">
        <PlanRow
          pills={
            <>
              {periodPill}
              <Pill tone="danger" icon="alert">
                {t('paymentFailed')}
              </Pill>
            </>
          }
          line={t('failed', {
            price,
            date: renewsShort,
            retry: formatDay(retryDay(subscription), 'short'),
            until: formatDay(graceEnds(subscription), 'long'),
          })}
          action={
            <Button size="md" onClick={onUpdateCard} className="gap-2 max-md:h-12 max-md:w-full">
              <ShellIcon name="card" size={18} />
              {t('updateCard')}
            </Button>
          }
        />
      </BillingCard>
    );
  }

  if (subscription.status === 'cancelled') {
    const lastDay = lastDayOfPlus(subscription);
    return (
      <BillingCard tone="plan">
        <PlanRow
          pills={
            <>
              {periodPill}
              <Pill tone="warning" icon="clock">
                {t('endsOn', { date: formatDay(lastDay, 'short') })}
              </Pill>
            </>
          }
          line={t('cancelled', { date: formatDay(lastDay, 'long') })}
          action={
            <Button
              size="md"
              onClick={onResume}
              isLoading={isBusy}
              className="gap-2 max-md:h-12 max-md:w-full"
            >
              {isBusy ? null : <ShellIcon name="refresh" size={18} />}
              {t('resume')}
            </Button>
          }
        />
      </BillingCard>
    );
  }

  const switchButton =
    isMonthly && !subscription.isSwitchingToAnnual ? (
      <Button
        variant="secondary"
        size="md"
        onClick={onSwitchToAnnual}
        className="max-md:h-12 max-md:w-full"
      >
        {t('switchToAnnual', { saving: formatMoney(ANNUAL_SAVING) })}
      </Button>
    ) : null;

  return (
    <BillingCard tone="plan">
      <PlanRow
        pills={
          <>
            {subscription.isSwitchingToAnnual ? (
              <Pill tone="brand">{t('annualFrom', { date: renewsShort })}</Pill>
            ) : (
              periodPill
            )}
            <Pill tone="success" icon="check">
              {t('active')}
            </Pill>
          </>
        }
        line={
          subscription.isSwitchingToAnnual
            ? t('switching', {
                monthly: price,
                lastDay: formatDay(lastDayOfPlus(subscription), 'short'),
                annual: formatMoney(PLUS_PRICE.annual),
                date: renews,
              })
            : t(isMonthly ? 'priceMonthly' : 'priceAnnual', { price, date: renews })
        }
        action={switchButton}
        footer={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <TextButton tone="danger" onClick={onCancel} className="text-body-md">
              {t('cancel')}
            </TextButton>
            {subscription.isSwitchingToAnnual ? (
              <TextButton onClick={onKeepMonthly} className="text-body-md">
                {t('keepMonthly')}
              </TextButton>
            ) : null}
          </div>
        }
      />
    </BillingCard>
  );
}

/** Name and pills over a line, the main action at the end (under it on phones). */
function PlanRow({
  pills,
  line,
  action,
  footer,
}: {
  pills: ReactNode;
  line: string;
  action: ReactNode;
  footer?: ReactNode;
}) {
  const t = useTranslations('Billing.Plus');
  return (
    <div className="flex gap-4 max-md:flex-col md:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <PlanName name={t('name')}>{pills}</PlanName>
        <p className="text-body-sm text-fg-secondary md:text-body-md">{line}</p>
        {footer ? <div className="mt-3 max-md:order-last">{footer}</div> : null}
      </div>
      {action}
    </div>
  );
}

/** Usage this month: meters on Free, "Unlimited" on Plus. */
export function UsageCard({ subscription }: { subscription: Subscription | null }) {
  const t = useTranslations('Billing.Usage');
  const today = toDay(new Date());
  const month = formatDay(today, 'month');
  const title = (
    <>
      <span className="md:hidden">{t('phoneTitle', { month })}</span>
      <span className="max-md:hidden">{t('title')}</span>
    </>
  );
  const subtitle = <span className="max-md:hidden">{month}</span>;
  const isPastDue = subscription?.status === 'pastDue';

  if (subscription) {
    // A failed renewal starts a new month: nothing used yet.
    const used = isPastDue ? { videoMinutes: 0, partnerRequests: 0 } : SAMPLE_USAGE;
    return (
      <BillingCard title={title} subtitle={subtitle} titleId="billing-usage">
        <ul className="flex flex-col gap-4">
          <UnlimitedRow
            icon="video"
            label={t('videoMinutes')}
            detail={t('plusMinutes', { used: used.videoMinutes, hours: FAIR_USE_HOURS })}
            shortDetail={t('plusMinutesShort', { used: used.videoMinutes })}
          />
          <UnlimitedRow
            icon="search-user"
            label={t('partnerRequests')}
            detail={t('plusRequests', { count: used.partnerRequests })}
            shortDetail={t('plusRequestsShort', { count: used.partnerRequests })}
          />
        </ul>
      </BillingCard>
    );
  }

  const minutesLeft = Math.max(0, FREE_LIMITS.videoMinutes - SAMPLE_USAGE.videoMinutes);
  const requestsLeft = Math.max(0, FREE_LIMITS.partnerRequests - SAMPLE_USAGE.partnerRequests);
  const minutesReset = nextMonthStart(today);
  const requestsReset = nextMonday(today);
  const time = formatClock(SAMPLE_SESSION.time);
  return (
    <BillingCard title={title} subtitle={subtitle} titleId="billing-usage">
      <div className="flex flex-col gap-4">
        <UsageMeter
          label={t('videoMinutes')}
          value={t('minutesUsed', {
            used: SAMPLE_USAGE.videoMinutes,
            limit: FREE_LIMITS.videoMinutes,
          })}
          shortValue={t('minutesUsedShort', {
            used: SAMPLE_USAGE.videoMinutes,
            limit: FREE_LIMITS.videoMinutes,
          })}
          used={SAMPLE_USAGE.videoMinutes}
          limit={FREE_LIMITS.videoMinutes}
          detail={t('minutesLeft', {
            left: minutesLeft,
            date: formatDay(minutesReset, 'short'),
            share: shareOfSession(minutesLeft, SAMPLE_SESSION.minutes),
            length: SAMPLE_SESSION.minutes,
          })}
          shortDetail={t('minutesLeftShort', {
            left: minutesLeft,
            date: formatDay(minutesReset, 'short'),
          })}
        />
        <UsageMeter
          label={t('partnerRequests')}
          value={t('requestsUsed', {
            used: SAMPLE_USAGE.partnerRequests,
            limit: FREE_LIMITS.partnerRequests,
          })}
          shortValue={t('requestsUsedShort', {
            used: SAMPLE_USAGE.partnerRequests,
            limit: FREE_LIMITS.partnerRequests,
          })}
          used={SAMPLE_USAGE.partnerRequests}
          limit={FREE_LIMITS.partnerRequests}
          detail={t('requestsLeft', {
            left: requestsLeft,
            date: formatDay(requestsReset, 'weekday'),
          })}
          shortDetail={t('requestsLeftShort', {
            left: requestsLeft,
            date: formatDay(requestsReset, 'weekday'),
          })}
        />
        {minutesLeft < SAMPLE_SESSION.minutes ? (
          <div className="flex items-start gap-3 rounded-lg bg-warning-bg px-4 py-3 md:items-center">
            <ShellIcon
              name="alert"
              size={18}
              className="mt-0.5 shrink-0 text-icon-warning md:mt-0"
            />
            <p className="min-w-0 flex-1 text-body-sm text-fg">
              <span className="max-md:hidden">
                {t('sessionWarning', {
                  length: SAMPLE_SESSION.minutes,
                  name: SAMPLE_SESSION.partner,
                  time,
                  left: minutesLeft,
                })}
              </span>
              <span className="md:hidden">
                {t('sessionWarningShort', { time, left: minutesLeft })}
              </span>
            </p>
            <Link
              href={SHELL_ROUTES.checkout}
              className={cn(
                'shrink-0 rounded-sm text-body-md font-medium text-link hover:underline max-md:hidden',
                FOCUS,
              )}
            >
              {t('upgrade')}
            </Link>
          </div>
        ) : null}
      </div>
    </BillingCard>
  );
}

/** How much of a session the minutes left would cover, in words the copy can pick from. */
export function shareOfSession(minutesLeft: number, sessionMinutes: number) {
  const share = minutesLeft / sessionMinutes;
  if (share >= 1) return 'whole';
  if (share < 0.2) return 'none';
  if (share < 0.29) return 'quarter';
  if (share < 0.42) return 'third';
  if (share < 0.58) return 'half';
  if (share < 0.71) return 'twoThirds';
  return 'threeQuarters';
}

function UsageMeter({
  label,
  value,
  shortValue,
  used,
  limit,
  detail,
  shortDetail,
}: {
  label: string;
  value: string;
  shortValue: string;
  used: number;
  limit: number;
  detail: string;
  shortDetail: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-body-md font-medium text-fg">{label}</p>
        <p className="text-body-sm text-fg-secondary md:text-body-md">
          <span className="max-md:hidden">{value}</span>
          <span className="md:hidden">{shortValue}</span>
        </p>
      </div>
      <Meter used={used} limit={limit} label={label} />
      <p className="text-caption text-fg-secondary">
        <span className="max-md:hidden">{detail}</span>
        <span className="md:hidden">{shortDetail}</span>
      </p>
    </div>
  );
}

function UnlimitedRow({
  icon,
  label,
  detail,
  shortDetail,
}: {
  icon: ShellIconName;
  label: string;
  detail: string;
  shortDetail: string;
}) {
  const t = useTranslations('Billing.Usage');
  return (
    <li className="flex items-center gap-3">
      <ShellIcon name={icon} size={20} className="shrink-0 text-icon-brand max-md:hidden" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-body-md font-medium text-fg">{label}</p>
        <p className="text-caption text-fg-secondary">
          <span className="max-md:hidden">{detail}</span>
          <span className="md:hidden">{shortDetail}</span>
        </p>
      </div>
      <Pill tone="success" icon="check">
        {t('unlimited')}
      </Pill>
    </li>
  );
}

/** Premium, coming in 2027: its two features and Join the waitlist. */
export function PremiumCard({
  isWaitlisted,
  onJoin,
  isJoining,
}: {
  isWaitlisted: boolean;
  onJoin: () => void;
  isJoining: boolean;
}) {
  const t = useTranslations('Billing.Premium');
  return (
    <BillingCard
      tone="brand"
      titleId="billing-premium"
      title={
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {t('title')}
          <span className="text-caption font-medium text-link">
            {t('coming', { year: PREMIUM_YEAR })}
          </span>
        </span>
      }
    >
      <ul className="flex flex-col gap-2.5">
        <FeatureLine icon="sparkle">{t('groupMocks', { count: PREMIUM_GROUP_SIZE })}</FeatureLine>
        <FeatureLine icon="sparkle">{t('examiner')}</FeatureLine>
      </ul>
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
  const t = useTranslations('Billing.Premium');
  return isWaitlisted ? (
    <Button
      variant="secondary"
      size="md"
      fullWidth
      disabled
      className="animate-fade-in gap-2 max-md:h-12"
    >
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
      className="max-md:h-12"
    >
      {t('join')}
    </Button>
  );
}
