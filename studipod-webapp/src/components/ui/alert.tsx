import Image from 'next/image';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

export type AlertTone = 'danger' | 'warning' | 'success' | 'info';

const toneStyles: Record<AlertTone, { box: string; title: string; icon: string }> = {
  danger: {
    box: 'border-danger-subtle bg-danger-bg',
    title: 'text-danger-fg',
    icon: '/icons/ui/alert-20-danger.svg',
  },
  warning: {
    box: 'border-warning-subtle bg-warning-bg',
    title: 'text-warning-fg',
    icon: '/icons/ui/alert-20-warning.svg',
  },
  success: {
    box: 'border-success-subtle bg-success-bg',
    title: 'text-success-fg',
    icon: '/icons/ui/check-circle-20-success.svg',
  },
  info: {
    box: 'border-info-subtle bg-info-bg',
    title: 'text-info-fg',
    icon: '/icons/ui/info-20.svg',
  },
};

type AlertProps = {
  tone: AlertTone;
  title: ReactNode;
  children?: ReactNode;
  /** Link or button under the text, for example "Log in →". */
  action?: ReactNode;
  className?: string;
};

/**
 * Inline banner from the design (Alert/*): radius 12, 12px by 16px padding, 20px icon,
 * 14/20 medium title in the tone colour and 13/18 body. Danger and warning are announced
 * straight away; success and info politely.
 */
export function Alert({ tone, title, children, action, className }: AlertProps) {
  const styles = toneStyles[tone];
  const isUrgent = tone === 'danger' || tone === 'warning';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      className={cn(
        'flex w-full animate-enter items-start gap-3 rounded-lg border px-4 py-3',
        styles.box,
        className,
      )}
    >
      <Image
        src={styles.icon}
        alt=""
        width={20}
        height={20}
        unoptimized
        className="size-5 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cn('text-body-md font-medium', styles.title)}>{title}</p>
        {children ? <div className="text-body-sm text-fg">{children}</div> : null}
        {action ? <div className="text-caption font-medium">{action}</div> : null}
      </div>
    </div>
  );
}
