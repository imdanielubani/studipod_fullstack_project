'use client';

import { useTranslations } from 'next-intl';
import type { KeyboardEvent } from 'react';

import { cn } from '@/lib/utilities/cn';

import { GROUPS_TABS, type GroupsTab } from '../lib/groups-tab';

export type { GroupsTab };

type GroupsTabsProps = {
  value: GroupsTab;
  counts: { mine: number | null; invitations: number | null };
  onChange: (tab: GroupsTab) => void;
  idFor: (tab: GroupsTab) => { tab: string; panel: string };
};

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

/**
 * My groups · Invitations · Discover: an underlined row with count badges on tablet and
 * desktop, a segmented control with "Invitations · 1" on phones (the same tabs as Sessions).
 * Arrow keys, Home and End move between tabs and select them.
 */
export function GroupsTabs({ value, counts, onChange, idFor }: GroupsTabsProps) {
  const t = useTranslations('Groups');

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = GROUPS_TABS.indexOf(value);
    const move = MOVES[event.key];
    let next: number | null = null;
    if (move !== undefined) next = (index + move + GROUPS_TABS.length) % GROUPS_TABS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = GROUPS_TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    const tab = GROUPS_TABS[next] ?? 'mine';
    onChange(tab);
    requestAnimationFrame(() => document.getElementById(idFor(tab).tab)?.focus());
  };

  const countOf = (tab: GroupsTab) => (tab === 'discover' ? null : counts[tab]);

  return (
    <div
      role="tablist"
      aria-label={t('tabsLabel')}
      onKeyDown={onKeyDown}
      className="flex shrink-0 gap-1 rounded-xl bg-subtle p-1 md:gap-6 md:rounded-none md:border-b md:border-line md:bg-transparent md:p-0"
    >
      {GROUPS_TABS.map((tab) => {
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
            <span className="truncate md:hidden">
              {t(`tabs.${tab}`)}
              {count !== null && count > 0 ? ` · ${count}` : ''}
            </span>
            <span className="hidden md:inline">{t(`tabs.${tab}`)}</span>
            {count !== null && count > 0 ? (
              <span
                key={count}
                className={cn(
                  'hidden animate-pop rounded-full px-1.5 text-caption font-medium motion-reduce:animate-none md:inline',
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
