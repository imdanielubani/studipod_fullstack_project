'use client';

import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { formatDay } from '@/features/settings/lib/sample-settings';
import { cn } from '@/lib/utilities/cn';

import type { Resource, ResourceKind } from '../api';
import { resourceProblemOf } from '../lib/resource-files';

/** Small caps label: a card's kind line and the All resources heading. */
export const OVERLINE =
  'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

/** White bordered card the library sits on. */
export const CARD = 'rounded-2xl border border-line bg-surface';

/** One column on phones, two on tablets, three on wide desktops. */
export const RESOURCE_GRID = 'grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3';

export const resourceHref = (id: string): Route =>
  `${SHELL_ROUTES.resources}/${encodeURIComponent(id)}` as Route;

/** Native select look shared by the filters and the forms. */
export const SELECT = cn(
  'h-11 w-full cursor-pointer appearance-none rounded-md border border-line-strong bg-surface py-0 pr-9 pl-3 text-body-sm text-fg md:h-9',
  'transition-[border-color,box-shadow] duration-150 ease-out',
  'focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none',
  'disabled:cursor-not-allowed disabled:opacity-50',
);

/** A labelled native select with the chevron. */
export function SelectBox({
  label,
  value,
  onChange,
  children,
  isLabelHidden = false,
  isInvalid = false,
  describedBy,
  disabled,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  isLabelHidden?: boolean;
  isInvalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label
        htmlFor={id}
        className={cn(isLabelHidden ? 'sr-only' : 'text-body-sm font-medium text-fg')}
      >
        {label}
      </label>
      <span className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          aria-invalid={isInvalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className={cn(SELECT, isInvalid && 'border-danger')}
        >
          {children}
        </select>
        <ShellIcon
          name="chev"
          size={14}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-icon"
        />
      </span>
    </div>
  );
}

const KIND_TILES: Record<ResourceKind, { tone: string; icon: ShellIconName }> = {
  pdf: { tone: 'bg-danger-bg text-icon-danger', icon: 'file-pdf' },
  word: { tone: 'bg-info-bg text-info-fg', icon: 'file-word' },
  powerpoint: { tone: 'bg-warning-bg text-icon-warning', icon: 'file-slides' },
};

const TILE_SIZES = {
  sm: { box: 'size-8 rounded-md', icon: 16 },
  md: { box: 'size-12 rounded-xl', icon: 22 },
  lg: { box: 'size-16 rounded-xl', icon: 28 },
} as const;

/**
 * The file's type as a coloured tile with its own icon (PDF, Word, PowerPoint). No words
 * show; screen readers hear "PDF document" and the like.
 */
export function FileTypeTile({
  kind,
  size = 'md',
}: {
  kind: ResourceKind;
  size?: keyof typeof TILE_SIZES;
}) {
  const t = useTranslations('Resources.kindNames');
  const tile = KIND_TILES[kind];
  return (
    <span
      role="img"
      aria-label={t(kind)}
      className={cn('grid shrink-0 place-items-center', TILE_SIZES[size].box, tile.tone)}
    >
      <ShellIcon name={tile.icon} size={TILE_SIZES[size].icon} />
    </span>
  );
}

/** "PLAB 1", or "All Health exams" for a whole category. */
export function useScopeLabel() {
  const t = useTranslations('Resources');
  return (resource: Pick<Resource, 'exam' | 'category' | 'isWholeCategory'>) =>
    resource.isWholeCategory || !resource.exam
      ? t('wholeCategory', { category: resource.category?.name ?? '' })
      : resource.exam.name;
}

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

/** Who added it: their photo (or initials) and full name, or the StudiPod team. */
export function UploaderLine({ resource, size = 24 }: { resource: Resource; size?: 24 | 32 }) {
  const t = useTranslations('Resources');
  const uploader = resource.uploader;
  return (
    <span className="flex min-w-0 items-center gap-2 text-body-sm text-fg-secondary">
      {uploader ? (
        <Avatar initials={initialsOf(uploader.fullName)} photoUrl={uploader.photoUrl} size={size} />
      ) : (
        <span
          aria-hidden
          className={cn(
            'grid shrink-0 place-items-center rounded-full bg-brand-soft text-icon-brand',
            size === 32 ? 'size-8' : 'size-6',
          )}
        >
          <ShellIcon name="check-circle" size={size === 32 ? 16 : 12} />
        </span>
      )}
      <span className="truncate">{uploader ? uploader.fullName : t('studipodTeam')}</span>
    </span>
  );
}

/** "12 Dec 2026" in the candidate's chosen date format. */
export const addedDate = (iso: string) =>
  formatDay(new Date(iso), { withYear: true, withWeekday: false });

/** Bones in the shape of the resource cards. */
export function ResourcesLoading({ count = 6 }: { count?: number }) {
  const t = useTranslations('Resources.states');
  return (
    <div role="status" aria-label={t('loading')} className={RESOURCE_GRID}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={cn(CARD, 'flex flex-col gap-3 p-4 md:p-5')}>
          <div className="flex items-center gap-2">
            <Bone className="size-8 shrink-0 rounded-md" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Bone className="h-3 w-1/3" />
              <Bone className="h-3 w-1/2" />
            </div>
          </div>
          <Bone className="h-4 w-2/3" />
          <Bone className="h-3 w-full" />
          <Bone className="h-5 w-1/3 rounded-full" />
          <Bone className="h-9 w-28" />
        </div>
      ))}
    </div>
  );
}

/** Empty, nothing found, not found and error: an icon, title, words and actions. */
export function ResourcesStateCard({
  icon,
  tone = 'brand',
  title,
  body,
  footnote,
  children,
}: {
  icon: ShellIconName;
  tone?: 'brand' | 'danger';
  title: string;
  body: string;
  footnote?: string;
  children?: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        CARD,
        'flex min-h-[280px] w-full flex-1 animate-pop flex-col items-center justify-center gap-3 px-5 py-10 text-center md:gap-4 md:px-10',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-14 place-items-center rounded-full',
          tone === 'danger' ? 'bg-danger-bg text-icon-danger' : 'bg-brand-soft text-icon-brand',
        )}
      >
        <ShellIcon name={icon} size={28} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {title}
      </h2>
      <p className="max-w-[460px] text-body-md text-fg-secondary">{body}</p>
      {children ? (
        <div className="flex w-full max-w-[440px] flex-col gap-3 md:w-auto md:max-w-none md:flex-row md:justify-center">
          {children}
        </div>
      ) : null}
      {footnote ? <p className="text-caption text-fg-tertiary">{footnote}</p> : null}
    </section>
  );
}

export function ResourcesError({
  onRetry,
  isRetrying,
  reference,
}: {
  onRetry: () => void;
  isRetrying: boolean;
  reference?: string | undefined;
}) {
  const t = useTranslations('Resources.states');
  return (
    <ResourcesStateCard
      icon="alert"
      tone="danger"
      title={t('errorTitle')}
      body={t('errorBody')}
      footnote={reference ? t('errorReference', { reference }) : undefined}
    >
      <Button size="md" onClick={onRetry} isLoading={isRetrying} className="h-12 md:h-10">
        <ShellIcon name="refresh" size={18} />
        {t('tryAgain')}
      </Button>
    </ResourcesStateCard>
  );
}

/** Toasts for the library: a success, or why something didn't go through. */
export function useResourceToasts() {
  const t = useTranslations('Resources');
  return {
    success: (id: string, title: string, description: string) =>
      notify.success({
        id: `resources-${id}`,
        title,
        description,
        dismissLabel: t('toasts.dismiss'),
      }),
    info: (id: string, title: string, description: string) =>
      notify.info({ id: `resources-${id}`, title, description, dismissLabel: t('toasts.dismiss') }),
    failed: (id: string, error: unknown) =>
      notify.error({
        id: `resources-${id}`,
        title: t('toasts.failedTitle'),
        description: t(`problems.${resourceProblemOf(error)}`),
        dismissLabel: t('toasts.dismiss'),
      }),
  };
}
