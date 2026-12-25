'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ROUTES } from '@/constants/routes';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { cn } from '@/lib/utilities/cn';

import { SHELL_ROUTES } from '../lib/navigation';
import type { ShellData } from '../lib/shell-data';
import { ShellIcon, type ShellIconName } from './shell-icon';

/**
 * Most urgent first: only the first applicable banner shows. A decision notice from
 * Moderation (its own banner) ranks after offline and before verify email.
 */
export const BANNER_PRIORITY = ['error', 'offline', 'verifyEmail', 'minutesLow'] as const;
export type BannerKind = (typeof BANNER_PRIORITY)[number];

const KIND_STYLE: Record<
  BannerKind,
  { icon: ShellIconName; box: string; tint: string; role: 'alert' | 'status' }
> = {
  error: {
    icon: 'alert',
    box: 'bg-danger-bg border-danger-subtle',
    tint: 'text-icon-danger',
    role: 'alert',
  },
  offline: {
    icon: 'wifi-off',
    box: 'bg-warning-bg border-warning-subtle',
    tint: 'text-icon-warning',
    role: 'alert',
  },
  verifyEmail: {
    icon: 'mail',
    box: 'bg-info-bg border-info-subtle',
    tint: 'text-icon-brand',
    role: 'status',
  },
  minutesLow: {
    icon: 'video',
    box: 'bg-warning-bg border-warning-subtle',
    tint: 'text-icon-warning',
    role: 'status',
  },
};

/** Video minutes left at which the "minutes low" banner shows. */
export const MINUTES_LOW_THRESHOLD = 10;

/** Video minutes left this month; null while they aren't counted (or are unlimited). */
function minutesLeftOf(data: ShellData): number | null {
  const minutes = data.billing?.videoMinutes;
  if (!minutes || minutes.used === null || minutes.limit === null) return null;
  return Math.max(minutes.limit - minutes.used, 0);
}

/** The Free plan is running out of video minutes (the "minutes low" banner applies). */
export function isMinutesLow(data: ShellData): boolean {
  const minutesLeft = minutesLeftOf(data);
  return data.plan === 'free' && minutesLeft !== null && minutesLeft <= MINUTES_LOW_THRESHOLD;
}

type BannerProps = {
  kind: BannerKind;
  message: string;
  actionLabel: string;
  onAction: () => void;
  onDismiss: () => void;
  dismissLabel: string;
  /** Another icon in the kind's colours (account notices use the same banner). */
  icon?: ShellIconName;
};

/**
 * Page-level banner (design "Banner") under the top bar: icon, message, one action and a
 * close button. Phones give the message the full width and put the action under it; from
 * 640px everything sits on one row. Rises in when it appears.
 */
export function Banner({
  kind,
  message,
  actionLabel,
  onAction,
  onDismiss,
  dismissLabel,
  icon,
}: BannerProps) {
  const style = KIND_STYLE[kind];
  return (
    <div
      role={style.role}
      className={cn(
        'flex animate-enter items-start gap-3 rounded-lg border py-3 pr-2 pl-4 sm:items-center md:pr-3',
        style.box,
      )}
    >
      <ShellIcon name={icon ?? style.icon} size={20} className={cn('shrink-0', style.tint)} />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
        <p className="min-w-0 text-body-sm text-pretty text-fg sm:flex-1">{message}</p>
        <button
          type="button"
          onClick={onAction}
          className="-mx-1 min-h-8 shrink-0 cursor-pointer rounded-sm px-1 text-body-md font-medium whitespace-nowrap text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {actionLabel}
        </button>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissLabel}
        className="-my-2.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-icon transition-colors duration-150 ease-out hover:bg-black/5 focus-visible:shadow-focus focus-visible:outline-none sm:-my-2 md:size-8"
      >
        <ShellIcon name="x" size={18} />
      </button>
    </div>
  );
}

/** Banners that wait while a Moderation decision notice is showing. */
const BELOW_ACCOUNT_NOTICE: ReadonlySet<BannerKind> = new Set(['verifyEmail', 'minutesLow']);

/**
 * Chooses the banner for the shell: a failed renewal from the billing API, offline from the
 * browser, verify email from the signed-in account, and minutes low from plan usage (once
 * video minutes are counted). A dismissed banner stays hidden for this visit.
 * `hasAccountNotice`: a decision notice is showing, so the less urgent banners wait for it,
 * and only one banner is ever shown.
 */
export function ShellBanner({
  data,
  isEmailVerified,
  hasAccountNotice = false,
}: {
  data: ShellData;
  isEmailVerified: boolean;
  hasAccountNotice?: boolean;
}) {
  const t = useTranslations('Shell.Banner');
  const isOnline = useOnlineStatus();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [dismissed, setDismissed] = useState<ReadonlySet<BannerKind>>(new Set());
  const minutesLeft = minutesLeftOf(data);

  const applies: Record<BannerKind, boolean> = {
    error: data.billing?.needsPayment ?? false,
    offline: !isOnline,
    verifyEmail: data.user !== null && !isEmailVerified,
    minutesLow: isMinutesLow(data),
  };
  const kind = BANNER_PRIORITY.find(
    (value) =>
      applies[value] &&
      !dismissed.has(value) &&
      !(hasAccountNotice && BELOW_ACCOUNT_NOTICE.has(value)),
  );
  if (!kind) return null;

  const actions: Record<BannerKind, () => void> = {
    error: () => router.push(SHELL_ROUTES.subscription),
    // Retry reloads the page's data, never the page, so nothing typed is lost.
    offline: () => void queryClient.refetchQueries({ type: 'active' }),
    verifyEmail: () => router.push(ROUTES.verifyEmail),
    minutesLow: () => router.push(SHELL_ROUTES.plans),
  };

  return (
    <Banner
      key={kind}
      kind={kind}
      message={t(`${kind}.message`, {
        email: data.user?.email ?? '',
        minutes: minutesLeft ?? 0,
        plan: data.billing?.planName ?? '',
      })}
      actionLabel={t(`${kind}.action`)}
      onAction={actions[kind]}
      onDismiss={() => setDismissed((set) => new Set([...set, kind]))}
      dismissLabel={t('dismiss')}
    />
  );
}
