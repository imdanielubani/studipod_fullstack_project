'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

/** The reel-shaped card the states sit in: full screen on phones, 9:16 on wider screens. */
const STATE_CARD =
  'relative flex h-full w-full flex-col overflow-hidden bg-white/[0.06] md:aspect-[9/16] md:w-auto md:rounded-2xl md:bg-[#1e293b]/80';

/** A soft bar on the dark background that shimmers every 1.6s (still under reduced motion). */
function DarkBone({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('block rounded-full bg-white/10 motion-safe:animate-pulse', className)}
    />
  );
}

/** Loading (design "Reels, loading"): an empty reel with the author and caption as bones. */
export function ReelsLoading() {
  const t = useTranslations('Feed.Reels');
  return (
    <div role="status" aria-busy="true" className={cn(STATE_CARD, 'animate-fade-in justify-end')}>
      <span className="sr-only">{t('loading')}</span>
      <span aria-hidden className="absolute inset-0 bg-white/[0.03] motion-safe:animate-pulse" />
      <div className="relative flex flex-col gap-2.5 p-5 pb-8 md:p-6">
        <DarkBone className="size-8" />
        <DarkBone className="h-2.5 w-2/5" />
        <DarkBone className="h-2.5 w-4/5" />
        <DarkBone className="h-2.5 w-1/2" />
      </div>
    </div>
  );
}

type ReelsMessageProps = {
  icon: ShellIconName;
  title: string;
  body: string;
  action?: ReactNode;
  /** Errors are announced straight away. */
  isAlert?: boolean;
};

/** Empty and error states (design "Reels, empty", "Reels, error", "Reels, partners (empty)"). */
export function ReelsMessage({ icon, title, body, action, isAlert }: ReelsMessageProps) {
  return (
    <div className={cn(STATE_CARD, 'items-center justify-center')}>
      <div
        role={isAlert ? 'alert' : undefined}
        className="flex max-w-[360px] animate-enter flex-col items-center gap-2 px-8 text-center"
      >
        <span className="mb-2 grid size-11 place-items-center rounded-full bg-white/12 text-white">
          <ShellIcon name={icon} size={20} />
        </span>
        <h2 className="text-body-lg font-semibold text-white">{title}</h2>
        <p className="text-body-sm text-white/70">{body}</p>
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}

/** The blue button under an empty or error state. */
export function ReelsStateButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button size="md" onClick={onClick} className="h-10 bg-[#2563eb] px-5 hover:bg-[#1d4ed8]">
      {children}
    </Button>
  );
}
