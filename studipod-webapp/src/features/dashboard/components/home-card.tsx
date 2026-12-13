'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Bone, ListBone } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

/** Home cards: white, 1px border, radius 16, 16px padding on phones and 20 from tablet. */
export const CARD = 'flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 md:p-5';

export const LINK =
  'rounded-sm text-body-md font-medium whitespace-nowrap text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

export const PILL = 'rounded-full px-2 py-0.5 text-caption font-medium whitespace-nowrap';

type CardHeaderProps = {
  id: string;
  title: string;
  action?: ReactNode;
};

/** Card title (H4, 16/24 semibold) with an optional link on the right. */
export function CardHeader({ id, title, action }: CardHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-h4 font-semibold text-fg">
        {title}
      </h2>
      {action}
    </div>
  );
}

export function CardLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={cn(LINK, className)} {...props} />;
}

type CardEmptyProps = {
  icon: ShellIconName;
  title: string;
  body: string;
  action: { href: Route; label: string };
  className?: string;
};

/** A card with nothing to show yet: icon, title, one line and a way forward. */
export function CardEmpty({ icon, title, body, action, className }: CardEmptyProps) {
  return (
    <div
      className={cn(
        'flex animate-fade-in flex-col items-center gap-2 px-2 py-3 text-center md:py-6',
        className,
      )}
    >
      <span aria-hidden className="mb-2 grid size-12 place-items-center rounded-full bg-brand-soft">
        <ShellIcon name={icon} size={20} className="text-icon-brand" />
      </span>
      <p className="text-body-md font-medium text-fg">{title}</p>
      <p className="text-body-sm text-fg-secondary">{body}</p>
      <Link
        href={action.href}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'mt-1 max-md:h-10')}
      >
        {action.label}
      </Link>
    </div>
  );
}

type CardErrorProps = {
  title: string;
  body?: string;
  bodyShort?: string;
  onRetry: () => void;
};

/**
 * A card whose data failed to load: the error stays inside it, so the rest of Home still
 * works, with Try again. Fades in (no movement under reduced motion).
 */
export function CardError({ title, body, bodyShort, onRetry }: CardErrorProps) {
  const t = useTranslations('Home');
  const fullBody = body ?? t('cardError.body');
  const shortBody = bodyShort ?? t('cardError.bodyShort');
  return (
    <div
      role="alert"
      className="flex animate-fade-in flex-col gap-3 rounded-lg border border-danger-subtle bg-danger-bg p-4 md:flex-row md:items-center"
    >
      <div className="flex flex-1 items-start gap-3 md:items-center">
        <ShellIcon name="alert" size={20} className="text-icon-danger" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body-md font-medium text-danger-fg">{title}</p>
          <p className="text-body-sm text-fg">
            <span className="md:hidden">{shortBody}</span>
            <span className="hidden md:inline">{fullBody}</span>
          </p>
        </div>
      </div>
      <Button variant="secondary" size="sm" onClick={onRetry} className="max-md:h-10">
        <ShellIcon name="refresh" size={16} className="text-icon-strong" />
        {t('cardError.tryAgain')}
      </Button>
    </div>
  );
}

/** A card's own skeleton while its data loads: rows of bones, read out once as loading. */
export function CardLoading({ rows, label }: { rows: number; label: string }) {
  return (
    <div role="status" aria-busy="true" className="flex animate-fade-in flex-col gap-4">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <ListBone key={index} circle="size-10" />
      ))}
    </div>
  );
}

/** Skeleton partner cards, in the shape of the three suggestions. */
export function PartnerCardsLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className="-mx-4 flex animate-fade-in gap-3 overflow-hidden px-4 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:px-0"
    >
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex w-[260px] shrink-0 flex-col gap-3 rounded-lg border border-line p-4 md:w-auto"
        >
          <ListBone circle="size-11" />
          <Bone className="h-5 w-20 rounded-full" />
          <Bone className="h-2.5 w-full" />
          <Bone className="h-2.5 w-4/5" />
          <Bone className="h-8 w-full" />
        </div>
      ))}
    </div>
  );
}
