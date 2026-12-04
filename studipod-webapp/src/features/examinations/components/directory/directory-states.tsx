'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

const PANEL =
  'flex min-h-[420px] flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-5 py-10 text-center md:min-h-[550px] md:gap-4 md:px-10';

type StatePanelProps = {
  icon: ShellIconName;
  tone: 'brand' | 'danger';
  title: string;
  body: string;
  action: ReactNode;
  role?: 'alert';
};

function StatePanel({ icon, tone, title, body, action, role }: StatePanelProps) {
  const titleId = useId();
  return (
    <section role={role} aria-labelledby={titleId} className={cn(PANEL, 'animate-pop')}>
      <span
        aria-hidden
        className={cn(
          'grid size-[52px] place-items-center rounded-full',
          tone === 'brand' ? 'bg-brand-soft text-icon-brand' : 'bg-subtle text-icon-danger',
        )}
      >
        <ShellIcon name={icon} size={22} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {title}
      </h2>
      <p className="max-w-[460px] text-body-md text-fg-secondary">{body}</p>
      {action}
    </section>
  );
}

type DirectoryEmptyProps = {
  /** The search, or empty when the filters alone match nothing. */
  query: string;
  /** Set when only a category is chosen (no country): "No Tech exams yet". */
  categoryLabel: string | null;
  onRequest: () => void;
  /** Shown as "Clear filters" when the filters differ from the defaults. */
  onClear?: () => void;
};

/** No results (design "search — no results"): search icon, the query, Request an exam. */
export function DirectoryEmpty({ query, categoryLabel, onRequest, onClear }: DirectoryEmptyProps) {
  const t = useTranslations('ExamDirectory');
  const search = query.trim();
  const title = (() => {
    if (search) return t('empty.searchTitle', { query: search });
    if (categoryLabel) return t('empty.categoryTitle', { category: categoryLabel });
    return t('empty.filtersTitle');
  })();
  return (
    <StatePanel
      icon="search"
      tone="brand"
      title={title}
      body={search ? t('empty.searchBody') : t('empty.categoryBody')}
      action={
        <div className="flex flex-col items-center gap-3 md:flex-row">
          <Button size="md" onClick={onRequest} className="h-11 md:h-10">
            <ShellIcon name="plus" size={16} />
            {t('request')}
          </Button>
          {onClear ? (
            <Button variant="secondary" size="md" onClick={onClear} className="h-11 md:h-10">
              {t('empty.clear')}
            </Button>
          ) : null}
        </div>
      }
    />
  );
}

/** Couldn't load (design "couldn’t load (error)"): announced, with Try again. */
export function DirectoryError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('ExamDirectory.error');
  return (
    <StatePanel
      role="alert"
      icon="alert"
      tone="danger"
      title={t('title')}
      body={t('body')}
      action={
        <Button size="md" onClick={onRetry} className="h-11 md:h-10">
          <ShellIcon name="refresh" size={16} />
          {t('retry')}
        </Button>
      }
    />
  );
}

/** One card's skeleton, in the shape of the exam card. */
function CardBone() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between">
        <Bone className="size-[34px] rounded-[10px]" />
        <Bone className="h-2.5 w-24" />
      </div>
      <Bone className="h-4 w-full" />
      <Bone className="h-6 w-full" />
      <Bone className="h-6 w-full" />
      <Bone className="h-2.5 w-2/5" />
      <div className="flex items-center gap-2">
        <Bone className="h-7 w-32 rounded-full" />
        <Bone className="h-2.5 w-16" />
      </div>
    </div>
  );
}

/** Loading (design "Exam directory — loading"): ten card skeletons in the grid. */
export function DirectoryGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div
      aria-hidden
      className="grid grid-cols-1 gap-4 md:gap-5 @min-[560px]/dir:grid-cols-2 @min-[960px]/dir:grid-cols-3"
    >
      {Array.from({ length: count }, (_, index) => (
        <CardBone key={index} />
      ))}
    </div>
  );
}

/** Whole-page skeleton for the route's loading state: header, filters, notice and grid. */
export function DirectorySkeleton() {
  const t = useTranslations('ExamDirectory.count');
  return (
    <div role="status" aria-busy="true" className="@container/dir flex flex-col gap-4 md:gap-5">
      <span className="sr-only">{t('loading')}</span>
      <div className="hidden flex-col gap-2 md:flex">
        <Bone className="h-8 w-64" />
        <Bone className="h-4 w-[420px] max-w-full" />
      </div>
      <div className="flex flex-col gap-3 md:flex-row">
        <Bone className="h-10 flex-1 rounded-[10px]" />
        <div className="flex gap-3">
          <Bone className="h-10 flex-1 rounded-[10px] md:w-40" />
          <Bone className="h-10 flex-1 rounded-[10px] md:w-44" />
        </div>
      </div>
      <Bone className="hidden h-11 rounded-xl md:block" />
      <Bone className="h-3 w-28" />
      <DirectoryGridSkeleton count={6} />
    </div>
  );
}

/** Detail skeleton: back link, header, three tiles, then the two columns of cards. */
export function DirectoryDetailSkeleton() {
  const t = useTranslations('ExamDirectory.detail');
  return (
    <div role="status" aria-busy="true" className="@container/dexam flex flex-col gap-5">
      <span className="sr-only">{t('loading')}</span>
      <Bone className="hidden h-4 w-32 md:block" />
      <div className="flex items-center gap-4">
        <Bone className="hidden size-14 shrink-0 rounded-xl md:block" />
        <div className="flex flex-1 flex-col gap-2">
          <Bone className="h-8 w-1/2 max-w-[320px]" />
          <Bone className="h-4 w-3/4 max-w-[380px]" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {[0, 1, 2].map((tile) => (
          <Bone key={tile} className="h-20 rounded-xl" />
        ))}
      </div>
      <div className="flex flex-col gap-5 @min-[1000px]/dexam:flex-row">
        <div className="flex flex-1 flex-col gap-5">
          <Bone className="h-32 rounded-xl" />
          <Bone className="h-44 rounded-xl" />
        </div>
        <Bone className="h-48 rounded-xl @min-[1000px]/dexam:w-[360px]" />
      </div>
    </div>
  );
}
