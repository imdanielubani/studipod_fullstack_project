'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

/** The reel-shaped card the states sit in: full screen on phones, 9:16 on wider screens. */
const STATE_CARD =
  'relative flex h-full w-full flex-col overflow-hidden bg-white/[0.06] md:aspect-[9/16] md:w-auto md:rounded-2xl';

/** A soft bar on the dark background that shimmers every 1.6s (still under reduced motion). */
function DarkBone({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('block rounded-full bg-white/[0.14] motion-safe:animate-pulse', className)}
    />
  );
}

/** Loading (design "Reels, loading"): an empty reel with the author and caption as bones. */
export function ReelsLoading() {
  const t = useTranslations('Feed.Reels');
  return (
    <div role="status" aria-busy="true" className={cn(STATE_CARD, 'animate-fade-in justify-end')}>
      <span className="sr-only">{t('loading')}</span>
      <div className="relative flex flex-col items-start gap-3 px-8 pb-[100px] md:pb-8 lg:px-10">
        <DarkBone className="size-10" />
        <DarkBone className="h-3 w-40 lg:w-[180px]" />
        <DarkBone className="h-2.5 w-80 max-w-full lg:w-[380px]" />
        <DarkBone className="h-2.5 w-[200px] max-w-full lg:w-[260px]" />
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
        className="flex animate-enter flex-col items-center gap-3 px-10 text-center"
      >
        <span className="grid size-14 place-items-center rounded-full bg-white/10 text-white">
          <ShellIcon name={icon} size={26} />
        </span>
        <h2 className="text-h4 font-semibold text-white">{title}</h2>
        <p className="text-body-md text-white/75">{body}</p>
        {action}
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
    <Button
      size="md"
      onClick={onClick}
      className="h-[38px] rounded-[10px] bg-[#2563eb] px-[18px] text-body-sm font-medium hover:bg-[#1d4ed8]"
    >
      {children}
    </Button>
  );
}
