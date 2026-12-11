import type { ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

type FieldMessageProps = {
  id?: string;
  tone?: 'error' | 'neutral';
  children: ReactNode;
  className?: string;
};

/**
 * Line under a field. Errors: a 14px alert icon aligned to the first line and 13/18 medium
 * danger text that wraps cleanly; helper text stays 12/16 tertiary.
 */
export function FieldMessage({ id, tone = 'error', children, className }: FieldMessageProps) {
  return (
    <p
      id={id}
      className={cn(
        'flex w-full animate-fade-in items-start gap-1.5',
        tone === 'error'
          ? 'text-body-sm font-medium text-danger-fg'
          : 'items-center gap-1 text-caption text-fg-tertiary',
        className,
      )}
    >
      {tone === 'error' ? (
        <span aria-hidden className="mt-0.5 shrink-0 text-icon-danger">
          <ShellIcon name="alert" size={14} />
        </span>
      ) : null}
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}
