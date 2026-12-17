'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { LogOutDialog } from '@/features/authentication/components/log-out-dialog';
import { cn } from '@/lib/utilities/cn';

import { settingsHref, SETTINGS_MENU, type MenuGroup } from '../../lib/sections';
import { describeDevice, useHomeSummary, type HomeSummary } from './home-data';
import { AccountHero, AttentionCard, SettingRowLink, SettingTile } from './home-parts';

const OVERLINE =
  'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-secondary uppercase';

const noop = () => () => {};
/** "Chrome, Windows" once in the browser (nothing on the server, so nothing to mismatch). */
function useThisDevice(): { browser: string; system: string } | null {
  const agent = useSyncExternalStore(
    noop,
    () => navigator.userAgent,
    () => null,
  );
  return agent ? describeDevice(agent) : null;
}

/** Matches a setting by its name or what it covers, ignoring case. */
function useGroupFilter(query: string) {
  const t = useTranslations('Settings');
  const needle = query.trim().toLowerCase();
  return (group: MenuGroup): MenuGroup => {
    if (!needle) return group;
    const items = group.items.filter((item) =>
      `${t(`Nav.items.${item.id}`)} ${t(`Home.descriptions.${item.id}`)}`
        .toLowerCase()
        .includes(needle),
    );
    return { ...group, items };
  };
}

function SearchBox({
  query,
  onChange,
  className,
}: {
  query: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const t = useTranslations('Settings.Home');
  const inputRef = useRef<HTMLInputElement>(null);

  // "/" jumps to search from anywhere on the page (not while typing in another field).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (!inputRef.current || inputRef.current.offsetParent === null) return;
      event.preventDefault();
      inputRef.current.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      role="search"
      className={cn(
        'flex h-11 items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5',
        'transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-brand-primary focus-within:shadow-focus',
        className,
      )}
    >
      <ShellIcon name="search" size={18} className="shrink-0 text-icon" />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && query) {
            event.preventDefault();
            onChange('');
          }
        }}
        placeholder={t('search')}
        aria-label={t('search')}
        aria-keyshortcuts="/"
        className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden"
      />
      {query ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={t('searchClear')}
          className="grid size-7 cursor-pointer place-items-center rounded-md text-icon transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="x" size={16} />
        </button>
      ) : (
        <kbd
          aria-hidden
          className="rounded-md bg-subtle px-1.5 py-0.5 font-sans text-caption text-fg-secondary max-md:hidden"
        >
          /
        </kbd>
      )}
    </div>
  );
}

/** What still needs doing: two-step off, then no photo. Nothing shows once both are done. */
function Attention({ summary, isPhone }: { summary: HomeSummary; isPhone: boolean }) {
  const t = useTranslations('Settings.Home');
  const titleId = useId();
  const hasTwoStep = !summary.isTwoStepOn;
  const hasPhoto = !isPhone && summary.photoUrl === null;
  if (!hasTwoStep && !hasPhoto) return null;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className={cn(OVERLINE, isPhone && 'sr-only')}>
        {t('attention')}
      </h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {hasTwoStep ? (
          <AttentionCard
            tone="warning"
            icon="lock"
            title={t('twoStepTitle')}
            body={isPhone ? t('twoStepBodyShort') : t('twoStepBody')}
            action={t('twoStepAction')}
            href={settingsHref('security')}
          />
        ) : null}
        {hasPhoto ? (
          <AttentionCard
            tone="brand"
            icon="image"
            title={t('photoTitle')}
            body={t('photoBody')}
            action={t('photoAction')}
            href={settingsHref('profile')}
          />
        ) : null}
      </div>
    </section>
  );
}

function LogOutRow({ className }: { className?: string }) {
  const t = useTranslations('Settings.Home');
  const device = useThisDevice();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-3', className)}>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={cn(
          'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-danger-subtle bg-surface px-4 text-body-md font-medium text-danger-fg md:h-10',
          'transition-colors duration-150 ease-out hover:bg-danger-bg focus-visible:shadow-focus focus-visible:outline-none active:bg-danger-bg',
          'max-md:w-full',
        )}
      >
        <ShellIcon name="logout" size={18} />
        {t('logOut')}
      </button>
      {device ? (
        <p className="text-body-sm text-fg-tertiary max-md:w-full max-md:text-center">
          {t('signedIn', device)}
        </p>
      ) : null}
      <LogOutDialog open={isOpen} onClose={() => setIsOpen(false)} />
    </div>
  );
}

function NoMatches({ query }: { query: string }) {
  const t = useTranslations('Settings.Home');
  return (
    <div
      role="status"
      className="flex animate-enter flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-10 text-center"
    >
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-subtle">
        <ShellIcon name="search" size={22} className="text-icon" />
      </span>
      <p className="text-body-md text-fg-secondary">{t('searchEmpty', { query: query.trim() })}</p>
    </div>
  );
}

/** Tablet and desktop: the tiles, three across on desktop and two on tablet. */
function TileGroups({ groups, summary }: { groups: MenuGroup[]; summary: HomeSummary }) {
  const t = useTranslations('Settings.Nav.groups');
  return groups.map((group) => (
    <section
      key={group.id}
      aria-labelledby={`settings-home-${group.id}`}
      className="flex flex-col gap-3"
    >
      <h2 id={`settings-home-${group.id}`} className={OVERLINE}>
        {t(group.id)}
      </h2>
      <ul className="grid enter-stagger grid-cols-2 gap-4 xl:grid-cols-3">
        {group.items.map((item) => (
          <li key={item.id} className="flex">
            <SettingTile item={item} chip={summary.chips[item.id]} />
          </li>
        ))}
      </ul>
    </section>
  ));
}

/** Phones: one list card per group, each row with its state on the right. */
function ListGroups({ groups, summary }: { groups: MenuGroup[]; summary: HomeSummary }) {
  const t = useTranslations('Settings.Nav.groups');
  return groups.map((group) => (
    <nav
      key={group.id}
      aria-labelledby={`settings-list-${group.id}`}
      className="flex flex-col gap-2"
    >
      <h2 id={`settings-list-${group.id}`} className={cn(OVERLINE, 'px-1')}>
        {t(group.id)}
      </h2>
      <ul className="flex enter-stagger flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {group.items.map((item) => (
          <li key={item.id}>
            <SettingRowLink item={item} value={summary.values[item.id]} />
          </li>
        ))}
      </ul>
    </nav>
  ));
}

/**
 * `/settings` (design "Settings home", redesigned 16 Dec 2026): the account card, a search,
 * what needs attention, then every setting as a coloured tile showing its state, and Log
 * out. Phones: the same in a single column, with list rows in place of tiles.
 */
export function SettingsHomeView() {
  const t = useTranslations('Settings');
  const summary = useHomeSummary();
  const [query, setQuery] = useState('');
  const filter = useGroupFilter(query);
  const groups = SETTINGS_MENU.map(filter).filter((group) => group.items.length > 0);
  const isSearching = query.trim().length > 0;

  return (
    <div className="flex flex-col gap-5 md:gap-7">
      <header className="flex flex-col gap-4 max-md:hidden lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-h1 font-bold tracking-[-0.45px] text-fg">{t('title')}</h1>
          <p className="text-body-md text-fg-secondary">{t('Home.subtitle')}</p>
        </div>
        <SearchBox query={query} onChange={setQuery} className="w-full lg:w-[360px]" />
      </header>
      <h1 className="sr-only md:hidden">{t('title')}</h1>

      <AccountHero summary={summary} />
      <SearchBox query={query} onChange={setQuery} className="md:hidden" />

      {isSearching ? null : (
        <>
          <div className="max-md:hidden">
            <Attention summary={summary} isPhone={false} />
          </div>
          <div className="md:hidden">
            <Attention summary={summary} isPhone />
          </div>
        </>
      )}

      {groups.length === 0 ? (
        <NoMatches query={query} />
      ) : (
        <>
          <div className="flex flex-col gap-7 max-md:hidden">
            <TileGroups groups={groups} summary={summary} />
          </div>
          <div className="flex flex-col gap-4 md:hidden">
            <ListGroups groups={groups} summary={summary} />
          </div>
        </>
      )}

      <LogOutRow className="pt-1" />
    </div>
  );
}
