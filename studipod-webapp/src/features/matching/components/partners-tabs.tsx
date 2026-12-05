'use client';

import { useTranslations } from 'next-intl';
import type { KeyboardEvent } from 'react';

import { cn } from '@/lib/utilities/cn';

import { PARTNERS_TABS, type PartnersTab } from '../lib/sample-partners';

type PartnersTabsProps = {
  value: PartnersTab;
  counts: { partners: number; requests: number };
  onChange: (tab: PartnersTab) => void;
  idFor: (tab: PartnersTab) => { tab: string; panel: string };
};

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

/**
 * Discover · My partners · Requests (design tabs): an underlined tab row with count badges
 * on tablet and desktop; a segmented control with "Partners · 4" on phones. Arrow keys,
 * Home and End move between tabs and select them (WAI-ARIA tabs, automatic activation).
 */
export function PartnersTabs({ value, counts, onChange, idFor }: PartnersTabsProps) {
  const t = useTranslations('Partners');

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = PARTNERS_TABS.indexOf(value);
    const last = PARTNERS_TABS.length - 1;
    const move = MOVES[event.key];
    let next: number | null = null;
    if (move !== undefined) next = (index + move + PARTNERS_TABS.length) % PARTNERS_TABS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = last;
    if (next === null) return;
    event.preventDefault();
    const tab = PARTNERS_TABS[next] ?? 'discover';
    onChange(tab);
    requestAnimationFrame(() => document.getElementById(idFor(tab).tab)?.focus());
  };

  const countOf = (tab: PartnersTab) =>
    tab === 'partners' ? counts.partners : tab === 'requests' ? counts.requests : null;

  return (
    <div
      role="tablist"
      aria-label={t('tabsLabel')}
      onKeyDown={onKeyDown}
      className="flex gap-1 rounded-xl bg-subtle p-1 md:gap-6 md:rounded-none md:border-b md:border-line md:bg-transparent md:p-0"
    >
      {PARTNERS_TABS.map((tab) => {
        const isSelected = tab === value;
        const count = countOf(tab);
        const ids = idFor(tab);
        return (
          <button
            key={tab}
            id={ids.tab}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={ids.panel}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(tab)}
            className={cn(
              'relative flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-body-md font-medium whitespace-nowrap md:h-11 md:flex-none md:rounded-none md:px-0',
              'transition-[color,background-color,box-shadow] duration-200 ease-out focus-visible:shadow-focus focus-visible:outline-none',
              isSelected
                ? 'bg-surface text-fg shadow-elevation-xs md:bg-transparent md:text-link md:shadow-none'
                : 'text-fg-secondary hover:text-fg',
            )}
          >
            <span className="md:hidden">
              {tab === 'partners' ? t('tabs.partnersShort') : t(`tabs.${tab}`)}
              {count !== null ? ` · ${count}` : ''}
            </span>
            <span className="hidden md:inline">{t(`tabs.${tab}`)}</span>
            {count !== null ? (
              <span
                key={count}
                className={cn(
                  'hidden animate-pop rounded-full px-1.5 text-caption md:inline',
                  isSelected ? 'bg-brand-soft text-link' : 'bg-subtle text-fg-secondary',
                )}
              >
                {count}
              </span>
            ) : null}
            <span
              aria-hidden
              className={cn(
                'absolute inset-x-0 -bottom-px hidden h-0.5 origin-center rounded-full bg-action-primary transition-transform duration-200 ease-out md:block',
                isSelected ? 'scale-x-100' : 'scale-x-0',
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
