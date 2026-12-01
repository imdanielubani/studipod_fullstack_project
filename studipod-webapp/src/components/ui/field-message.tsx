import Image from 'next/image';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

type FieldMessageProps = {
  id?: string;
  tone?: 'error' | 'neutral';
  children: ReactNode;
  className?: string;
};

/** Line under a field: 14px alert icon and 12/16 danger text for errors, plain helper text otherwise. */
export function FieldMessage({ id, tone = 'error', children, className }: FieldMessageProps) {
  return (
    <p
      id={id}
      className={cn(
        'flex w-full animate-fade-in items-center gap-1 text-caption',
        tone === 'error' ? 'text-danger-fg' : 'text-fg-tertiary',
        className,
      )}
    >
      {tone === 'error' ? (
        <Image
          src="/icons/ui/alert-14-danger.svg"
          alt=""
          width={14}
          height={14}
          unoptimized
          className="size-3.5 shrink-0"
        />
      ) : null}
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}
