'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { cn } from '@/lib/utilities/cn';

import type { Country, CountryCode } from '../../api';
import { Flag } from './flag';
import { RadioDot } from './radio-dot';

/** Rows that rise in when the picker opens; the rest are off screen anyway. */
const STAGGERED_ROWS = 12;
const STAGGER_STEP_MS = 30;
const STAGGER_WINDOW_MS = 700;

const OVERLINE = 'text-[11px] leading-4 font-semibold uppercase tracking-[0.88px] text-fg-tertiary';

type Section = { key: string; title: string; countries: readonly Country[] };

type CountryListProps = {
  countries: readonly Country[];
  /** The staged country, or null. */
  selected: CountryCode | null;
  onChoose: (code: CountryCode) => void;
  /** Phones: 44px rows with a 20px radio and 14/20 names. */
  isPhone: boolean;
};

/**
 * Browse mode of "Choose your country": a SELECTED section, then A–Z sections, with an alphabet
 * index that jumps to a letter and follows the scroll position. Rows stagger in once when
 * the picker opens.
 */
export function CountryList({ countries, selected, onChoose, isPhone }: CountryListProps) {
  const t = useTranslations('Onboarding.Location.Picker');
  const scrollRef = useRef<HTMLDivElement>(null);
  const isOpening = useOpeningWindow();

  const byCode = useMemo(() => new Map(countries.map((item) => [item.code, item])), [countries]);
  const sections = useMemo<Section[]>(() => {
    const letters = new Map<string, Country[]>();
    for (const country of countries) {
      const letter = country.name.charAt(0).toLocaleUpperCase('en-GB');
      letters.set(letter, [...(letters.get(letter) ?? []), country]);
    }
    return [...letters.entries()].map(([letter, items]) => ({
      key: letter,
      title: letter,
      countries: items,
    }));
  }, [countries]);
  const chosen = selected === null ? [] : [byCode.get(selected)].flatMap((item) => item ?? []);

  const [currentLetter, setCurrentLetter] = useState(sections[0]?.key ?? '');

  const onScroll = () => {
    const container = scrollRef.current;
    if (!container) return;
    const headers = container.querySelectorAll<HTMLElement>('[data-letter]');
    let current = sections[0]?.key ?? '';
    headers.forEach((header) => {
      if (header.offsetTop <= container.scrollTop + 1) current = header.dataset.letter ?? current;
    });
    setCurrentLetter(current);
  };

  const jumpTo = (letter: string) => {
    const container = scrollRef.current;
    const header = container?.querySelector<HTMLElement>(`[data-letter="${letter}"]`);
    if (!container || !header) return;
    container.scrollTop = header.offsetTop;
    setCurrentLetter(letter);
  };

  // Where each section starts in the overall row order (for the opening stagger).
  const sectionStarts = sections.map(
    (_, index) =>
      chosen.length +
      sections.slice(0, index).reduce((total, section) => total + section.countries.length, 0),
  );
  const renderRows = (items: readonly Country[], sectionKey: string, start: number) =>
    items.map((country, offset) => {
      const index = start + offset;
      return (
        <CountryRow
          key={`${sectionKey}-${country.code}`}
          country={country}
          checked={selected === country.code}
          onChoose={onChoose}
          isPhone={isPhone}
          // The chosen country is listed twice (SELECTED and its letter): separate groups keep
          // both rows checked.
          group={sectionKey === 'selected' ? 'picker-country-selected' : 'picker-country'}
          staggerIndex={isOpening && index < STAGGERED_ROWS ? index : null}
        />
      );
    });

  return (
    <div className="flex min-h-0 flex-1 gap-2">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain"
      >
        {chosen.length > 0 ? (
          <>
            <p className={cn(OVERLINE, 'px-3 pt-1 pb-1')}>{t('selectedSection')}</p>
            {renderRows(chosen, 'selected', 0)}
          </>
        ) : null}
        {sections.map((section, sectionIndex) => (
          <div key={section.key} className="contents">
            <p data-letter={section.key} className={cn(OVERLINE, 'px-3 pt-2 pb-1')}>
              {section.title}
            </p>
            {renderRows(section.countries, section.key, sectionStarts[sectionIndex] ?? 0)}
          </div>
        ))}
      </div>
      {/* Letters share the height available, so the index never pushes the footer off short screens. */}
      <nav
        aria-label={t('index')}
        className="flex min-h-0 w-3.5 shrink-0 flex-col justify-between overflow-hidden md:w-4 md:justify-start"
      >
        {sections.map((section) => (
          <button
            key={section.key}
            type="button"
            onClick={() => jumpTo(section.key)}
            aria-label={t('jumpTo', { letter: section.key })}
            aria-current={section.key === currentLetter || undefined}
            className={cn(
              'flex max-h-4 min-h-0 flex-1 basis-0 cursor-pointer items-center justify-center rounded-xs text-caption leading-none transition-colors duration-150 ease-out md:h-4 md:flex-none md:basis-auto',
              'focus-visible:shadow-focus focus-visible:outline-none',
              section.key === currentLetter ? 'text-link' : 'text-fg-tertiary hover:text-fg',
            )}
          >
            {section.key}
          </button>
        ))}
      </nav>
    </div>
  );
}

type CountryRowProps = {
  country: Country;
  checked: boolean;
  onChoose: (code: CountryCode) => void;
  isPhone: boolean;
  /** Radio group name. */
  group?: string;
  /** Position in the opening stagger, or null once the list has settled. */
  staggerIndex?: number | null;
};

/** One country in the picker: radio, flag and name; the chosen row turns brand-soft. */
export function CountryRow({
  country,
  checked,
  onChoose,
  isPhone,
  group = 'picker-country',
  staggerIndex = null,
}: CountryRowProps) {
  const style: CSSProperties | undefined =
    staggerIndex === null ? undefined : { animationDelay: `${staggerIndex * STAGGER_STEP_MS}ms` };
  return (
    <label
      style={style}
      className={cn(
        'flex shrink-0 cursor-pointer items-center gap-3 rounded-md',
        'transition-colors duration-150 ease-out has-focus-visible:shadow-focus',
        isPhone ? 'p-3' : 'px-3 py-2',
        checked ? 'bg-brand-soft' : 'hover:bg-subtle',
        staggerIndex !== null && 'animate-enter',
      )}
    >
      <input
        type="radio"
        name={group}
        value={country.code}
        checked={checked}
        onChange={() => onChoose(country.code)}
        className="sr-only"
      />
      <RadioDot
        checked={checked}
        className={
          isPhone
            ? cn('size-5', checked && 'shadow-[inset_0_0_0_5px_var(--color-border-focus)]')
            : undefined
        }
      />
      <Flag code={country.code} />
      <span
        className={cn(
          'min-w-0 flex-1 truncate transition-colors duration-150 ease-out',
          isPhone ? 'text-body-md' : 'text-body-sm',
          checked ? 'text-link' : 'text-fg',
        )}
      >
        {country.name}
      </span>
    </label>
  );
}

/** True for a moment after mounting, so the opening stagger plays once. */
function useOpeningWindow(): boolean {
  const [isOpening, setIsOpening] = useState(true);
  useEffect(() => {
    const timeout = setTimeout(() => setIsOpening(false), STAGGER_WINDOW_MS);
    return () => clearTimeout(timeout);
  }, []);
  return isOpening;
}
