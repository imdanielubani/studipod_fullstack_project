'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import type { Country, CountryCode } from '../../api';
import { CountryList, CountryRow } from './country-list';
import { createCountryLookup, normalise, toggleCode } from './location-data';

type CountryPickerProps = {
  open: boolean;
  /** The full catalogue; undefined while it loads. */
  countries: readonly Country[] | undefined;
  /** Countries chosen on the step when the picker opens. */
  selected: readonly CountryCode[];
  onCancel: () => void;
  onDone: (selected: CountryCode[]) => void;
};

/**
 * "Add countries": search all 195 countries. Tablet and desktop: a 560px popup. Phones: a
 * full-screen page with a top bar and a Done bar. Ticks are staged here; Done commits them
 * and Cancel (or the back arrow, Escape) discards them.
 */
export function CountryPicker({ open, countries, selected, onCancel, onDone }: CountryPickerProps) {
  const isWide = useMediaQuery(TABLET_UP);
  const titleId = useId();

  // A fresh body per opening, so the staged ticks and the search start from the step.
  const [openings, setOpenings] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setOpenings((count) => count + 1);
  }

  const body = open ? (
    <PickerBody
      key={openings}
      titleId={titleId}
      isPhone={!isWide}
      countries={countries}
      initial={selected}
      onCancel={onCancel}
      onDone={onDone}
    />
  ) : null;

  if (isWide) {
    return (
      <Dialog
        open={open}
        labelledBy={titleId}
        onDismiss={onCancel}
        className="md:w-[560px]"
        contentClassName="md:gap-4"
      >
        {body}
      </Dialog>
    );
  }
  return (
    <FullScreenDialog open={open} labelledBy={titleId} onDismiss={onCancel}>
      {body}
    </FullScreenDialog>
  );
}

type FullScreenDialogProps = {
  open: boolean;
  labelledBy: string;
  onDismiss: () => void;
  children: ReactNode;
};

/** Phones: a full-height page on the native <dialog> (focus trap, inert page, focus return). */
function FullScreenDialog({ open, labelledBy, onDismiss, children }: FullScreenDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Match the visible area exactly (browser bars and the on-screen keyboard included), so the
  // Done bar is never hidden below the screen on iOS or Android.
  useEffect(() => {
    const dialog = dialogRef.current;
    const viewport = window.visualViewport;
    if (!open || !dialog || !viewport) return undefined;
    const sync = () => {
      dialog.style.height = `${viewport.height}px`;
      dialog.style.top = `${viewport.offsetTop}px`;
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      dialog.style.height = '';
      dialog.style.top = '';
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className={cn(
        // 100vh first for browsers without dvh; the effect above then tracks the visible area.
        'fixed inset-x-0 top-0 m-0 h-[100vh] max-h-none w-full max-w-none overflow-hidden bg-surface p-0 backdrop:bg-overlay supports-[height:100dvh]:h-dvh',
        'open:animate-in open:ease-drawer open:animation-duration-300 open:fade-in-0 open:slide-in-from-bottom-6',
        'motion-reduce:open:slide-in-from-bottom-0',
      )}
    >
      {open ? children : null}
    </dialog>
  );
}

type PickerBodyProps = {
  titleId: string;
  isPhone: boolean;
  countries: readonly Country[] | undefined;
  initial: readonly CountryCode[];
  onCancel: () => void;
  onDone: (selected: CountryCode[]) => void;
};

function PickerBody({ titleId, isPhone, countries, initial, onCancel, onDone }: PickerBodyProps) {
  const t = useTranslations('Onboarding.Location');
  const tc = useTranslations('Onboarding.Common');
  const tp = useTranslations('Onboarding.Location.Picker');
  const [staged, setStaged] = useState<CountryCode[]>(() => [...initial]);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const toggle = (code: CountryCode) => setStaged((current) => toggleCode(current, code));
  const clearQuery = () => {
    setQuery('');
    inputRef.current?.focus();
  };
  const lookup = createCountryLookup(countries);
  const needle = normalise(query);
  const results = needle
    ? (countries ?? []).filter((item) => normalise(item.name).includes(needle))
    : null;

  const search = (
    <SearchField
      inputRef={inputRef}
      value={query}
      onChange={setQuery}
      onClear={clearQuery}
      placeholder={tp('searchPlaceholder', { count: countries?.length ?? 195 })}
      clearLabel={tp('clear')}
      isPhone={isPhone}
    />
  );

  const chips =
    staged.length > 0 ? (
      <div
        className={cn(
          'flex flex-wrap items-center gap-2',
          // Many chips scroll in two rows on phones instead of pushing the list away.
          isPhone && 'max-h-[60px] shrink-0 overflow-y-auto',
        )}
      >
        {isPhone ? null : <span className="text-caption text-fg-secondary">{tp('selected')}</span>}
        {staged.map((code) => (
          <Chip
            key={code}
            label={lookup(code).name}
            removeLabel={tp('remove', { country: lookup(code).name })}
            onRemove={() => toggle(code)}
          />
        ))}
      </div>
    ) : null;

  let list: ReactNode;
  if (!countries) {
    list = <p className="py-10 text-center text-body-sm text-fg-secondary">{tp('loading')}</p>;
  } else if (results === null) {
    list = (
      <CountryList countries={countries} selected={staged} onToggle={toggle} isPhone={isPhone} />
    );
  } else if (results.length === 0) {
    list = <NoResults query={query.trim()} onClear={clearQuery} />;
  } else {
    list = (
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        <p
          aria-live="polite"
          className="px-3 pb-1 text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase"
        >
          {tp('results', { count: results.length })}
        </p>
        {results.map((country) => (
          <CountryRow
            key={country.code}
            country={country}
            checked={staged.includes(country.code)}
            onToggle={toggle}
            isPhone={isPhone}
          />
        ))}
      </div>
    );
  }

  const counter = (
    <span className="min-w-0 flex-1 text-body-sm text-fg-secondary">
      {t('selectedCount', { count: staged.length })}
    </span>
  );

  if (isPhone) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex min-h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 pt-[env(safe-area-inset-top)]">
          <IconButton label={tp('back')} onClick={onCancel} size={44}>
            <Image
              src="/icons/onboarding/chevron-left-24-strong.svg"
              alt=""
              width={24}
              height={24}
              unoptimized
            />
          </IconButton>
          <h2 id={titleId} className="min-w-0 flex-1 text-h4 font-semibold text-fg">
            {tp('title')}
          </h2>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-[max(16px,env(safe-area-inset-left))] py-3">
          {search}
          {chips}
          {list}
        </div>
        <div className="flex shrink-0 items-center gap-3 border-t border-line bg-surface px-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))]">
          {counter}
          <Button type="button" onClick={() => onDone(staged)} className="h-12 px-6">
            {tp('done')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            {tp('title')}
          </h2>
          <p className="text-body-sm text-fg-secondary">{tp('subtitle')}</p>
        </div>
        <IconButton label={tc('close')} onClick={onCancel} size={36}>
          <Image
            src="/icons/onboarding/x-20-tertiary.svg"
            alt=""
            width={20}
            height={20}
            unoptimized
          />
        </IconButton>
      </div>
      {search}
      {chips}
      <div className={cn('flex flex-col', results === null ? 'h-80' : 'max-h-80')}>{list}</div>
      <div className="flex items-center gap-3">
        {counter}
        <Button type="button" variant="secondary" onClick={onCancel} className="h-10 px-4 md:h-10">
          {tp('cancel')}
        </Button>
        <Button type="button" onClick={() => onDone(staged)} className="h-10 px-4 md:h-10">
          {tp('done')}
        </Button>
      </div>
    </>
  );
}

type SearchFieldProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  placeholder: string;
  clearLabel: string;
  isPhone: boolean;
};

function SearchField({
  inputRef,
  value,
  onChange,
  onClear,
  placeholder,
  clearLabel,
  isPhone,
}: SearchFieldProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 rounded-md border bg-surface px-3',
        'transition-[border-color,box-shadow] duration-150 ease-out',
        isPhone ? 'h-12' : 'h-11',
        value
          ? 'border-focus shadow-[inset_0_0_0_1px_var(--color-border-focus)]'
          : 'border-line-strong focus-within:border-focus focus-within:shadow-[inset_0_0_0_1px_var(--color-border-focus)]',
      )}
    >
      <Image
        src="/icons/onboarding/search-18-tertiary.svg"
        alt=""
        width={18}
        height={18}
        unoptimized
        className="size-[18px] shrink-0"
      />
      <input
        ref={inputRef}
        type="search"
        // The picker sits inside the step's form: Enter must not submit the step.
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
        data-autofocus={isPhone ? undefined : ''}
        aria-label={placeholder}
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={onClear}
          aria-label={clearLabel}
          className="grid size-6 shrink-0 animate-fade-in cursor-pointer place-items-center rounded-sm focus-visible:shadow-focus focus-visible:outline-none"
        >
          <Image
            src="/icons/onboarding/x-20-tertiary.svg"
            alt=""
            width={16}
            height={16}
            unoptimized
          />
        </button>
      ) : null}
    </div>
  );
}

function Chip({
  label,
  removeLabel,
  onRemove,
}: {
  label: string;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <span className="flex h-[26px] animate-pop items-center gap-1 rounded-full border border-focus bg-brand-soft px-3 py-1 [animation-duration:200ms]">
      <span className="text-caption font-medium text-link">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="relative grid size-3.5 cursor-pointer place-items-center rounded-full after:absolute after:-inset-[5px] focus-visible:shadow-focus focus-visible:outline-none"
      >
        <Image src="/icons/onboarding/x-14-brand.svg" alt="" width={14} height={14} unoptimized />
      </button>
    </span>
  );
}

function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  const tp = useTranslations('Onboarding.Location.Picker');
  return (
    <div
      aria-live="polite"
      className="flex animate-fade-in flex-col items-center gap-2 px-4 py-10 text-center"
    >
      <Image
        src="/icons/onboarding/search-24-default.svg"
        alt=""
        width={28}
        height={28}
        unoptimized
      />
      <p className="text-body-md font-medium text-fg">{tp('noResultsTitle', { query })}</p>
      <p className="text-body-sm text-fg-secondary">{tp('noResultsBody')}</p>
      <button
        type="button"
        onClick={onClear}
        className="cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {tp('clearSearch')}
      </button>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  size,
  children,
}: {
  label: string;
  onClick: () => void;
  size: 36 | 44;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'grid shrink-0 cursor-pointer place-items-center rounded-md focus-visible:shadow-focus focus-visible:outline-none',
        size === 44 ? 'size-11' : '-m-2 size-9',
      )}
    >
      {children}
    </button>
  );
}
