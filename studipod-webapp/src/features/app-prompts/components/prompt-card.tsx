'use client';

import type { ReactNode } from 'react';

import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

/**
 * The invitation card in the shell's banner slot (same place and tokens as the shell
 * banners): icon, title, body, optional extra (the iPhone steps) and the actions. Phones stack
 * the actions under the text; from 640px they sit at the end of the row. It is a labelled
 * region, never takes focus when it appears, and rises in (fades only with reduced motion).
 */
export function PromptCard({
  id,
  icon,
  tone = 'info',
  title,
  body,
  extra,
  actions,
  isLeaving = false,
}: {
  id: string;
  icon: ShellIconName;
  tone?: 'info' | 'warning';
  title: string;
  body: string;
  extra?: ReactNode;
  actions: ReactNode;
  isLeaving?: boolean;
}) {
  const titleId = `${id}-title`;
  return (
    <section
      role="region"
      aria-labelledby={titleId}
      data-app-prompt={id}
      className={cn(
        'flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:gap-4',
        tone === 'info' ? 'border-info-subtle bg-info-bg' : 'border-warning-subtle bg-warning-bg',
        isLeaving ? 'pointer-events-none animate-leave' : 'animate-enter',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full bg-surface',
            tone === 'info' ? 'text-icon-brand' : 'text-icon-warning',
          )}
        >
          <ShellIcon name={icon} size={18} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={titleId} className="text-body-md font-semibold text-pretty text-fg">
            {title}
          </h2>
          <p className="text-body-sm text-pretty text-fg-secondary">{body}</p>
          {extra}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 max-sm:pl-12">{actions}</div>
    </section>
  );
}
