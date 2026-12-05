'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { MY_EXAMS, type Partner, type PartnerStatus } from '../../lib/sample-partners';
import { CARD, PersonAvatar, Pill } from '../partner-bits';
import { PartnerActionsMenu, type PartnerAction } from './partner-actions-menu';

type MyPartnersViewProps = {
  partners: readonly Partner[];
  onAction: (partner: Partner, action: PartnerAction) => void;
  onDiscover: () => void;
};

const STATUS_TONE: Record<PartnerStatus['kind'], 'success' | 'brand' | 'neutral'> = {
  next: 'success',
  proposed: 'brand',
  last: 'neutral',
  new: 'brand',
};

function StatusPill({ status }: { status: PartnerStatus }) {
  const t = useTranslations('Partners.myPartners.status');
  if (status.kind === 'new') return <Pill tone="brand">{t('new')}</Pill>;
  if (status.kind === 'last') {
    return (
      <Pill tone="neutral">
        <span className="md:hidden">{t('lastShort', { label: status.label })}</span>
        <span className="hidden md:inline">{t('last', { label: status.label })}</span>
      </Pill>
    );
  }
  return <Pill tone={STATUS_TONE[status.kind]}>{t(status.kind, { label: status.label })}</Pill>;
}

/**
 * My partners (design "Partners — my partners"): a search, the count, and one row per
 * partner with their next or last session and a ⋯ menu. Empty (design "no partners yet")
 * points back to Discover.
 */
export function MyPartnersView({ partners, onAction, onDiscover }: MyPartnersViewProps) {
  const t = useTranslations('Partners.myPartners');
  const searchId = useId();
  const [query, setQuery] = useState('');
  const examName = MY_EXAMS[0].name;

  if (partners.length === 0) {
    return (
      <section
        aria-labelledby={`${searchId}-empty`}
        className={cn(
          CARD,
          'flex min-h-[360px] animate-pop flex-col items-center justify-center gap-3 px-5 py-10 text-center',
        )}
      >
        <span
          aria-hidden
          className="grid size-[52px] place-items-center rounded-full bg-brand-soft text-icon-brand"
        >
          <ShellIcon name="search-user" size={22} />
        </span>
        <h2 id={`${searchId}-empty`} className="text-h3 font-semibold text-fg">
          {t('emptyTitle')}
        </h2>
        <p className="max-w-[420px] text-body-md text-fg-secondary">{t('emptyBody')}</p>
        <Button size="md" onClick={onDiscover} className="h-11 md:h-10">
          <ShellIcon name="search-user" size={16} />
          {t('emptyAction')}
        </Button>
      </section>
    );
  }

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? partners.filter((partner) =>
        [partner.name, partner.city].some((value) => value.toLowerCase().includes(needle)),
      )
    : partners;

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="hidden items-center justify-between gap-4 md:flex">
        <div className="relative w-full max-w-[320px]">
          <label htmlFor={searchId} className="sr-only">
            {t('searchLabel')}
          </label>
          <ShellIcon
            name="search"
            size={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-icon"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            maxLength={80}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('searchPlaceholder')}
            autoComplete="off"
            className="h-10 w-full rounded-[10px] border border-line bg-surface pr-3 pl-10 text-body-md text-fg transition-[border-color,box-shadow] duration-150 ease-out outline-none placeholder:text-fg-tertiary hover:border-line-strong focus:border-focus focus:shadow-focus"
          />
        </div>
        <p aria-live="polite" className="shrink-0 text-body-sm text-fg-secondary">
          {t('count', { count: visible.length })}
        </p>
      </div>

      {visible.length === 0 ? (
        <p
          className={cn(
            CARD,
            'animate-fade-in px-5 py-10 text-center text-body-md text-fg-secondary',
          )}
        >
          {t('noSearchResults', { query: query.trim() })}
        </p>
      ) : (
        <ul
          aria-label={t('listLabel')}
          className={cn(CARD, 'flex enter-stagger flex-col divide-y divide-line')}
        >
          {visible.map((partner) => (
            <PartnerRow
              key={partner.id}
              partner={partner}
              examName={examName}
              onAction={(action) => onAction(partner, action)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

type PartnerRowProps = {
  partner: Partner;
  examName: string;
  onAction: (action: PartnerAction) => void;
};

function PartnerRow({ partner, examName, onAction }: PartnerRowProps) {
  const t = useTranslations('Partners.myPartners');
  const isNew = partner.status.kind === 'new';
  return (
    <li
      data-partner={partner.id}
      className={cn(
        'flex items-start gap-3 px-4 py-4 transition-colors duration-150 ease-out first:rounded-t-2xl last:rounded-b-2xl hover:bg-canvas md:items-center md:gap-4 md:px-4',
        isNew && 'animate-pop bg-brand-soft/40',
      )}
    >
      <PersonAvatar initials={partner.initials} tone={partner.tone} size={44} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-fg">{partner.name}</p>
        <p className="text-body-sm text-fg-secondary md:text-caption">
          {t('details', { profession: partner.profession, city: partner.city, exam: examName })}
        </p>
        <p className="text-caption text-fg-tertiary">
          <span className="md:hidden">
            {isNew
              ? t('sinceTodayShort')
              : t('sinceShort', { since: partner.since, count: partner.sessions })}
          </span>
          <span className="hidden md:inline">
            {isNew
              ? t('sinceToday')
              : t('since', { since: partner.since, count: partner.sessions })}
          </span>
        </p>
        <div className="mt-1 md:hidden">
          <StatusPill status={partner.status} />
        </div>
      </div>
      <div className="hidden shrink-0 md:block">
        <StatusPill status={partner.status} />
      </div>
      <PartnerActionsMenu name={partner.name} onAction={onAction} />
    </li>
  );
}
