import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

type AuthHeadingProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  /** Status screens centre their heading (e.g. "Connecting to Google…"). */
  centred?: boolean;
};

/** H1 30/38 bold on tablet and desktop, 24/32 semibold on phones; 14/20 secondary subtitle. */
export function AuthHeading({ title, subtitle, badge, centred = false }: AuthHeadingProps) {
  return (
    <div className={cn('flex flex-col gap-4', centred && 'items-center text-center')}>
      {badge}
      <div className="flex flex-col gap-2">
        <h1 className="text-h2 font-semibold text-fg md:text-h1 md:font-bold">{title}</h1>
        {subtitle ? <p className="text-body-md text-fg-secondary">{subtitle}</p> : null}
      </div>
    </div>
  );
}

/**
 * "‹ Back to log in" at the top of a secondary screen (Reset password, Choose a new
 * password), above the heading, where people look for the way back.
 */
export function AuthBackLink({ href, children }: { href: Route; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-1 inline-flex w-fit items-center gap-1 rounded-sm py-1 pr-1 text-body-sm font-medium text-fg-secondary transition-colors hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
    >
      <ShellIcon name="chev-left" size={16} />
      {children}
    </Link>
  );
}

/** "or log in with email" rule. */
export function AuthDivider({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="h-px flex-1 bg-line" />
      <p className="text-caption text-fg-tertiary">{children}</p>
      <span aria-hidden className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Centred "Lead text + link" line, e.g. "New to StudiPod? Create an account". */
export function AuthFooterLink({
  lead,
  href,
  children,
}: {
  lead?: ReactNode;
  href: Route;
  children: ReactNode;
}) {
  return (
    <p className="flex flex-wrap justify-center gap-1 text-body-md">
      {lead ? <span className="text-fg-secondary">{lead}</span> : null}
      <TextLink href={href} className="font-medium">
        {children}
      </TextLink>
    </p>
  );
}

/** Small print: 12/16 tertiary, centred. */
export function AuthNote({ children }: { children: ReactNode }) {
  return <p className="text-center text-caption text-fg-tertiary">{children}</p>;
}

/** Inline brand link with the shared focus ring. `newTab` keeps the current form open. */
export function TextLink({
  href,
  className,
  children,
  newTab = false,
}: {
  href: Route;
  className?: string;
  children: ReactNode;
  newTab?: boolean;
}) {
  return (
    <Link
      href={href}
      {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={cn(
        'rounded-sm text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Inline action styled as a link (e.g. "resend the code", "Try again →"). */
export function TextAction({
  onClick,
  disabled,
  className,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none',
        'disabled:cursor-not-allowed disabled:text-fg-disabled disabled:no-underline',
        className,
      )}
    >
      {children}
    </button>
  );
}
