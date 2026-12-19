'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { cn } from '@/lib/utilities/cn';
import { raisesKeyboard } from '@/lib/utilities/focus';

import { useGlobalSearch } from '../lib/use-global-search';
import { SearchResults } from './search-results';
import { ShellIcon } from './shell-icon';

type SearchPaletteProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * Search palette (design "Desktop / Search open (⌘K)"): 640px, 96px from the top, over the
 * main column on a scrim. Arrow keys move through the results, Enter opens one, Esc closes.
 * Results come from `useGlobalSearch`: the server's people, exams, groups, sessions and chats
 * with the pages and help found on the device.
 *
 * Motion: it is opened often and from the keyboard, so it appears at once; only the scrim
 * fades (150ms) to soften the dimming.
 */
export function SearchPalette({ open, onClose }: SearchPaletteProps) {
  const t = useTranslations('Shell.Search');
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);

  const search = useGlobalSearch(query);
  const { results } = search;
  const active = results.find((result) => result.id === activeId) ?? results[0] ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Touch screens: the keyboard waits for a tap on the field.
      if (raisesKeyboard(inputRef.current)) dialog.focus();
      else inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const close = () => {
    setQuery('');
    setActiveId(null);
    onClose();
  };

  const move = (step: 1 | -1) => {
    if (results.length === 0) return;
    const index = active ? results.indexOf(active) : -1;
    const next = results[(index + step + results.length) % results.length];
    if (!next) return;
    setActiveId(next.id);
    document.getElementById(`${listId}-${next.id}`)?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && active && !event.nativeEvent.isComposing) {
      event.preventDefault();
      router.push(active.href);
      close();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-label={t('dialogLabel')}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className={cn(
        'm-0 h-full max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-overlay focus:outline-none',
      )}
    >
      {open ? (
        <div
          className="pointer-events-none flex h-full items-start justify-center px-4 pt-6 md:items-center md:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="pointer-events-auto flex h-fit max-h-[calc(100dvh-48px)] w-full max-w-[640px] flex-col overflow-hidden rounded-xl bg-surface shadow-elevation-xl md:max-h-[min(640px,calc(100dvh-96px))]">
            <div className="flex shrink-0 items-center gap-3 border-b border-line px-5 py-4">
              <ShellIcon name="search" size={20} className="text-icon" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls={results.length > 0 ? listId : undefined}
                aria-autocomplete="list"
                aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
                aria-label={t('inputLabel')}
                placeholder={t('placeholder')}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveId(null);
                }}
                onKeyDown={onKeyDown}
                enterKeyHint="go"
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent text-body-lg text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden"
              />
              <kbd className="rounded-xs border border-line px-1.5 font-sans text-caption font-medium text-fg-tertiary">
                {t('escKey')}
              </kbd>
            </div>
            <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain p-2">
              <SearchResults
                listId={listId}
                results={results}
                query={search.query}
                status={search.status}
                onRetry={search.retry}
                activeId={active?.id ?? null}
                onHover={setActiveId}
                onChoose={close}
                density="palette"
              />
            </div>
            <p className="hidden shrink-0 gap-5 bg-canvas px-5 py-2 text-caption whitespace-nowrap text-fg-tertiary md:flex">
              <span>{t('hints.move')}</span>
              <span>{t('hints.open')}</span>
              <span>{t('hints.close')}</span>
            </p>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
