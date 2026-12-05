import type { Route } from 'next';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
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
