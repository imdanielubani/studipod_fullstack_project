import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** White card used by the import, export and recent-imports sections. */
export function ImportCardShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:gap-5 sm:p-6',
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Icon tile, title and explanation at the top of a card. */
export function CardHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-4">
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-icon-brand"
      >
        <Icon className="size-[22px]" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-h3 font-semibold tracking-[-0.005em] text-fg">{title}</h2>
        <p className="text-body-sm text-fg-secondary">{description}</p>
      </div>
    </div>
  );
}
