'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { SelectField, type SelectOption } from '@/components/ui/select-field';
import { cn } from '@/lib/utilities/cn';

import type { Language } from '../../api';

/** Main language plus up to two more ("Second language", "Third language"). */
export const MAX_LANGUAGES = 3;

export type LanguageRow = { id: number; code: string };

type LanguageFieldsProps = {
  rows: readonly LanguageRow[];
  onChange: (rows: readonly LanguageRow[]) => void;
  languages: readonly Language[];
  isLoading: boolean;
  disabled: boolean;
  /** Label per position: "Study language", "Second language", "Third language". */
  labelFor: (index: number) => string;
  removeText: string;
  removeLabelFor: (index: number) => string;
  addText: string;
  placeholder: string;
  closeLabel: string;
  /** Shown under the first select when Continue is pressed with no language chosen. */
  firstError?: ReactNode;
};

/** Next free id for a new row (ids only key the rows; they are never saved). */
function nextId(rows: readonly LanguageRow[]): number {
  return rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
}

/**
 * Study language selects (design 11 · Onboarding, Study style). Each select offers only the
 * languages not chosen in the others. "Add another language" adds a row with the first
 * free language; added rows have a Remove link. Removing a row returns focus to "Add
 * another language".
 *
 * Motion: an added row rises in (`animate-enter`); the first row is part of the step's
 * own entrance.
 */
export function LanguageFields({
  rows,
  onChange,
  languages,
  isLoading,
  disabled,
  labelFor,
  removeText,
  removeLabelFor,
  addText,
  placeholder,
  closeLabel,
  firstError,
}: LanguageFieldsProps) {
  const addRef = useRef<HTMLButtonElement>(null);
  const focusAdd = useRef(false);
  const [initialIds] = useState(() => new Set(rows.map((row) => row.id)));

  useEffect(() => {
    if (!focusAdd.current) return;
    focusAdd.current = false;
    addRef.current?.focus();
  }, [rows]);

  const chosen = new Set(rows.map((row) => row.code));
  const firstFree = languages.find((language) => !chosen.has(language.code));
  // Another language only once every row has one (no stack of empty selects).
  const canAdd =
    rows.length < MAX_LANGUAGES &&
    rows.every((row) => row.code !== '') &&
    Boolean(firstFree) &&
    !isLoading;

  const optionsFor = (code: string): readonly SelectOption[] =>
    languages
      .filter((language) => language.code === code || !chosen.has(language.code))
      .map((language) => ({ value: language.code, label: language.name }));

  const update = (id: number, code: string) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, code } : row)));

  const remove = (id: number) => {
    focusAdd.current = true;
    onChange(rows.filter((row) => row.id !== id));
  };

  const add = () => {
    if (!firstFree) return;
    onChange([...rows, { id: nextId(rows), code: firstFree.code }]);
  };

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, index) => (
        <div key={row.id} className={cn(!initialIds.has(row.id) && 'animate-enter')}>
          <SelectField
            label={labelFor(index)}
            sheetTitle={labelFor(index)}
            closeLabel={closeLabel}
            placeholder={placeholder}
            options={optionsFor(row.code)}
            value={row.code}
            onChange={(code) => update(row.id, code)}
            disabled={disabled || isLoading}
            error={index === 0 ? firstError : undefined}
            labelAside={
              index > 0 ? (
                <button
                  type="button"
                  onClick={() => remove(row.id)}
                  disabled={disabled}
                  aria-label={removeLabelFor(index)}
                  className={cn(
                    'cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline',
                    'focus-visible:shadow-focus focus-visible:outline-none',
                    'disabled:cursor-not-allowed disabled:text-fg-disabled disabled:no-underline',
                  )}
                >
                  {removeText}
                </button>
              ) : null
            }
          />
        </div>
      ))}

      {canAdd ? (
        <button
          ref={addRef}
          type="button"
          onClick={add}
          disabled={disabled}
          className={cn(
            'inline-flex cursor-pointer items-center gap-1 self-start rounded-sm py-0.5 text-body-md font-medium text-link hover:underline',
            'focus-visible:shadow-focus focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:text-fg-disabled disabled:no-underline',
          )}
        >
          <Image
            src="/icons/onboarding/plus-16-brand.svg"
            alt=""
            width={16}
            height={16}
            unoptimized
          />
          {addText}
        </button>
      ) : null}
    </div>
  );
}
