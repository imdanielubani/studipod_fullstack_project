import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

export type AuthAlertTone = 'danger' | 'warning' | 'info' | 'success';

const TONES: Record<
  AuthAlertTone,
  { border: string; bar: string; badge: string; icon: ShellIconName }
> = {
  danger: {
    border: 'border-danger-subtle',
    bar: 'bg-danger',
    badge: 'bg-danger-bg text-icon-danger',
    icon: 'alert',
  },
  warning: {
    border: 'border-warning-subtle',
    bar: 'bg-warning',
    badge: 'bg-warning-bg text-icon-warning',
    icon: 'clock',
  },
  info: {
    border: 'border-info-subtle',
    bar: 'bg-info-fg',
    badge: 'bg-info-bg text-info-fg',
    icon: 'info',
  },
  success: {
    border: 'border-success-subtle',
    bar: 'bg-success',
    badge: 'bg-success-bg text-icon-success',
    icon: 'check-circle',
  },
};

type AuthAlertProps = {
  tone: AuthAlertTone;
  title: ReactNode;
  children?: ReactNode;
  /** Buttons under the text: one or two `AuthAlertAction`s. */
  actions?: ReactNode;
  /** Overrides the tone's icon, e.g. "wifi-off" for no connection. */
  icon?: ShellIconName;
  /** Small print under the actions, such as an error reference. */
  footnote?: ReactNode;
  className?: string;
};

/**
 * Message banner for the authentication screens: a white card with a coloured edge, the
 * icon in a tinted circle, a semibold title, secondary body text and real buttons for
 * what to do next. Danger and warning are announced straight away; info and success
 * politely.
 */
export function AuthAlert({
  tone,
  title,
  children,
  actions,
  icon,
  footnote,
  className,
}: AuthAlertProps) {
  const styles = TONES[tone];
  const isUrgent = tone === 'danger' || tone === 'warning';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      className={cn(
        'relative flex w-full animate-enter items-start gap-3 overflow-hidden rounded-xl border bg-surface py-3.5 pr-4 pl-5 shadow-elevation-xs',
        styles.border,
        className,
      )}
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1', styles.bar)} />
      <span
        aria-hidden
        className={cn(
          'grid size-8 shrink-0 animate-pop place-items-center rounded-full',
          styles.badge,
        )}
      >
        <ShellIcon name={icon ?? styles.icon} size={16} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1.5">
        <p className="text-body-md font-semibold text-fg">{title}</p>
        {children ? <div className="text-body-sm text-fg-secondary">{children}</div> : null}
        {actions ? <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div> : null}
        {footnote ? <p className="mt-1 text-caption text-fg-tertiary">{footnote}</p> : null}
      </div>
    </div>
  );
}

type AuthAlertActionProps = {
  children: ReactNode;
  icon?: ShellIconName;
  disabled?: boolean;
} & ({ onClick: () => void; href?: never } | { href: Route; onClick?: never });

/** A compact secondary button (32px) inside an `AuthAlert`; a link when given `href`. */
export function AuthAlertAction({ children, icon, disabled, onClick, href }: AuthAlertActionProps) {
  const className = cn(
    buttonVariants({ variant: 'secondary', size: 'sm' }),
    'gap-1.5 bg-surface text-body-sm',
  );
  const content = (
    <>
      {icon ? <ShellIcon name={icon} size={14} className="text-icon" /> : null}
      {children}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={className}>
      {content}
    </button>
  );
}
