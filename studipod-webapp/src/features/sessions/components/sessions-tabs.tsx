'use client';

import { useTranslations } from 'next-intl';
import type { KeyboardEvent } from 'react';

import { cn } from '@/lib/utilities/cn';

import { SESSIONS_TABS, type SessionsTab } from '../lib/sample-sessions';

type SessionsTabsProps = {
  value: SessionsTab;
  counts: { upcoming: number; requests: number };
  onChange: (tab: SessionsTab) => void;
  idFor: (tab: SessionsTab) => { tab: string; panel: string };
};

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

/**
 * Upcoming · Requests · History (design tabs): an underlined row with count badges on
 * tablet and desktop, a segmented control with "Upcoming · 3" on phones. Arrow keys, Home
 * and End move between tabs and select them (WAI-ARIA tabs, automatic activation).
 */
export function SessionsTabs({ value, counts, onChange, idFor }: SessionsTabsProps) {
  const t = useTranslations('Sessions');

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = SESSIONS_TABS.indexOf(value);
    const move = MOVES[event.key];
    let next: number | null = null;
    if (move !== undefined) next = (index + move + SESSIONS_TABS.length) % SESSIONS_TABS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = SESSIONS_TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    const tab = SESSIONS_TABS[next] ?? 'upcoming';
    onChange(tab);
    requestAnimationFrame(() => document.getElementById(idFor(tab).tab)?.focus());
  };

  const countOf = (tab: SessionsTab) =>
    tab === 'upcoming' ? counts.upcoming : tab === 'requests' ? counts.requests : null;

  return (
    <div
      role="tablist"
      aria-label={t('tabsLabel')}
      onKeyDown={onKeyDown}
      className="flex shrink-0 gap-1 rounded-xl bg-subtle p-1 md:gap-6 md:rounded-none md:border-b md:border-line md:bg-transparent md:p-0"
    >
      {SESSIONS_TABS.map((tab) => {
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
              'relative flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-body-md font-medium whitespace-nowrap md:flex-none md:rounded-none md:px-0',
              'transition-[color,background-color,box-shadow] duration-200 ease-out focus-visible:shadow-focus focus-visible:outline-none',
              isSelected
                ? 'bg-surface text-fg shadow-elevation-xs md:bg-transparent md:text-link md:shadow-none'
                : 'text-fg-secondary hover:text-fg',
            )}
          >
            <span className="md:hidden">
              {t(`tabs.${tab}`)}
              {count !== null && count > 0 ? ` · ${count}` : ''}
            </span>
            <span className="hidden md:inline">{t(`tabs.${tab}`)}</span>
            {count !== null && count > 0 ? (
              <span
                key={count}
                className={cn(
                  'hidden animate-pop rounded-full px-1.5 text-caption font-medium md:inline',
                  isSelected ? 'bg-brand-soft text-info-fg' : 'bg-subtle text-fg-secondary',
                )}
              >
                {count}
              </span>
            ) : null}
            {isSelected ? (
              <span
                aria-hidden
                className="absolute inset-x-0 -bottom-px hidden h-0.5 animate-fade-in bg-action-primary md:block"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
