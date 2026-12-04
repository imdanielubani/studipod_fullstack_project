import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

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
