'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Bone, FULL_STATE } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { SuggestionSource } from './people-logic';

export const OVERLINE =
  'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

/** Cards in the loading state: four from your partners' circles, six from all of StudiPod. */
const SKELETON_COUNTS: Readonly<Record<SuggestionSource, number>> = { partners: 4, everyone: 6 };

/** Loading (design "Suggested for you, loading"): card skeletons; rows on phones. */
export function SuggestedSkeleton({ sources }: { sources: readonly SuggestionSource[] }) {
  const t = useTranslations('Feed.Suggested');
  return (
    <div role="status" aria-busy="true" className="flex animate-fade-in flex-col gap-6">
      <span className="sr-only">{t('loading')}</span>
      {sources.map((source) => (
        <div key={source} className="flex flex-col gap-3">
          <p aria-hidden className={OVERLINE}>
            {t(`groups.${source}`)}
          </p>
          <ul className="flex flex-col gap-3 md:grid md:grid-cols-3 md:gap-4 xl:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
            {Array.from({ length: SKELETON_COUNTS[source] }, (_, index) => (
              <li key={index}>
                <div className="flex items-center gap-3 md:hidden">
                  <Bone className="size-10 rounded-full" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Bone className="h-3 w-36" />
                    <Bone className="h-3 w-52 max-w-full" />
                  </div>
                </div>
                <div className="hidden h-[196px] flex-col items-center gap-2.5 rounded-[14px] border border-line bg-surface px-3 pt-5 pb-3 md:flex">
                  <Bone className="size-14 rounded-full" />
                  <Bone className="mt-1 h-3 w-full" />
                  <Bone className="h-3 w-full" />
                  <Bone className="mt-auto h-8 w-full rounded-md" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

type StateCardProps = {
  icon: ShellIconName;
  tone: 'brand' | 'danger';
  title: string;
  body: string;
  action: string;
  onAction: () => void;
  isAlert?: boolean;
};

/** Empty and couldn't-load states: one tall white card with the message in its middle. */
function StateCard({ icon, tone, title, body, action, onAction, isAlert = false }: StateCardProps) {
  return (
    <div
      role={isAlert ? 'alert' : undefined}
      className={cn(
        FULL_STATE,
        // Down to just above the tab bar on phones, and near the bottom of the window on tablet
        // and desktop (design).
        'flex animate-enter flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-6 py-10 text-center max-md:min-h-[calc(100dvh-153px-env(safe-area-inset-bottom))] md:min-h-[calc(100dvh-252px)] lg:min-h-[calc(100dvh-232px)]',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'mb-1 grid size-14 place-items-center rounded-full',
          tone === 'brand' ? 'bg-brand-soft text-icon-brand' : 'bg-danger-bg text-danger-fg',
        )}
      >
        <ShellIcon name={icon} size={24} />
      </span>
      <h2 className="text-h4 font-semibold text-fg">{title}</h2>
      <p className="max-w-[430px] text-body-md text-fg-secondary">{body}</p>
      <Button size="md" onClick={onAction} className="mt-2">
        {action}
      </Button>
    </div>
  );
}

/** Empty (design "Suggested for you, empty"): nobody to suggest; Edit my exams. */
export function SuggestedEmpty({ onEditExams }: { onEditExams: () => void }) {
  const t = useTranslations('Feed.Suggested');
  return (
    <StateCard
      icon="users"
      tone="brand"
      title={t('emptyTitle')}
      body={t('emptyBody')}
      action={t('editExams')}
      onAction={onEditExams}
    />
  );
}

/** Couldn't load (design "Suggested for you, error"): Try again. */
export function SuggestedError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Feed.Suggested');
  return (
    <StateCard
      icon="alert"
      tone="danger"
      title={t('errorTitle')}
      body={t('errorBody')}
      action={t('tryAgain')}
      onAction={onRetry}
      isAlert
    />
  );
}
