'use client';

import { useTranslations } from 'next-intl';

import { Bone, ListBone } from '@/features/app-shell/components/page-states';
import { cn } from '@/lib/utilities/cn';

const CARD = 'flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 md:p-5';

function ListCard({ rows, withButton = false }: { rows: number; withButton?: boolean }) {
  return (
    <div className={CARD}>
      <Bone className="h-4 w-[140px] md:w-[124px]" />
      {Array.from({ length: rows }, (_, index) => (
        <ListBone key={index} circle="size-10 md:size-8" />
      ))}
      {withButton ? <Bone className="h-10 w-full md:hidden" /> : null}
    </div>
  );
}

/**
 * Home loading (design "Home — loading"): skeletons in the shape of Home while the shell
 * stays. Phones: the band and three stacked cards. Wider: the band with four tiles, then the
 * two columns. Shapes fade in and breathe; no movement under reduced motion.
 */
export function HomeSkeleton() {
  const t = useTranslations('Home');
  return (
    <div
      role="status"
      aria-busy="true"
      className="@container/home flex flex-1 animate-fade-in flex-col gap-4 md:gap-6"
    >
      <span className="sr-only">{t('loading')}</span>

      <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 md:gap-5 md:rounded-2xl md:p-6">
        <div className="flex flex-col gap-4 @min-[880px]/home:flex-row @min-[880px]/home:items-center">
          <div className="flex flex-1 flex-col gap-2">
            <Bone className="h-[22px] w-[220px] max-w-full md:h-7 md:w-[280px]" />
            <Bone className="h-3.5 w-40 md:w-[220px]" />
          </div>
          <Bone className="h-10 w-full md:hidden" />
          <div className="hidden gap-2 md:flex">
            <Bone className="h-10 w-[132px]" />
            <Bone className="h-10 w-[132px]" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 md:gap-4 @min-[880px]/home:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="flex h-[72px] flex-col gap-2 rounded-lg bg-subtle/60 p-3 md:h-auto md:bg-canvas md:p-4"
            >
              <Bone className="hidden h-3 w-24 md:block" />
              <Bone className="hidden h-6 w-12 md:block" />
              <Bone className="hidden h-2.5 w-16 md:block" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4 md:gap-6 @min-[1000px]/home:flex-row @min-[1000px]/home:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <ListCard rows={2} withButton />
          <ListCard rows={3} withButton />
        </div>
        <div
          className={cn(
            'flex flex-col gap-4 md:gap-6 @min-[1000px]/home:w-[352px] @min-[1000px]/home:shrink-0',
          )}
        >
          <div className="hidden md:block">
            <ListCard rows={1} />
          </div>
          <ListCard rows={3} withButton />
        </div>
      </div>
    </div>
  );
}
