'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { addChip, chipKey, removeChip } from './chip-list';

/** Longest subject or weak area the candidate can type. */
export const CHIP_MAX_LENGTH = 60;

const TONES = {
  brand: { chip: 'border-focus bg-brand-soft', icon: '/icons/onboarding/x-14-brand.svg' },
  accent: {
    chip: 'border-brand-accent bg-brand-accent-soft',
    icon: '/icons/onboarding/x-14-accent.svg',
  },
} as const;

type ChipInputProps = {
  label: string;
  /** "6 added" / "None yet". */
  counter: string;
  placeholder: string;
  addLabel: string;
  /** Visible text of the Add button ("Add"). */
  addText: string;
  removeLabel: (name: string) => string;
  values: readonly string[];
  onChange: (values: readonly string[]) => void;
  /** Subjects are blue (`brand`); weak areas are rose (`accent`). */
  tone: keyof typeof TONES;
  disabled?: boolean;
  /** Helper text under the chips, also read with the input. */
  description?: ReactNode;
};

/**
 * Free-text tag list (design 11 · Onboarding, Subjects & weak areas): a label with a count,
 * an input with an Add button, then the chips. Enter or Add appends the trimmed value
 * (empty values and case-insensitive repeats are ignored) and keeps focus in the input.
 * Removing a chip moves focus to the next chip, the previous one, or the input.
 *
 * Motion: chips added here pop in; chips already saved render still (the step's own
 * entrance covers them). Removal is instant.
 */
export function ChipInput({
  label,
  counter,
  placeholder,
  addLabel,
  addText,
  removeLabel,
  values,
  onChange,
  tone,
  disabled = false,
  description,
}: ChipInputProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;
  const [draft, setDraft] = useState('');
  const [added, setAdded] = useState<ReadonlySet<string>>(() => new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pendingFocus = useRef<number | null>(null);

  // After a removal, focus the chip now in the removed one's place, the last chip, or the input.
  useEffect(() => {
    const index = pendingFocus.current;
    if (index === null) return;
    pendingFocus.current = null;
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[data-chip-remove]');
    const target = buttons?.[Math.min(index, buttons.length - 1)];
    focusWithoutKeyboard(target ?? inputRef.current);
  }, [values]);

  const commit = () => {
    if (disabled) return;
    const next = addChip(values, draft);
    setDraft('');
    focusWithoutKeyboard(inputRef.current);
    if (next === values) return;
    setAdded((current) => new Set(current).add(chipKey(draft)));
    onChange(next);
  };

  const remove = (index: number) => {
    if (disabled) return;
    pendingFocus.current = index;
    onChange(removeChip(values, index));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    // Enter adds the chip here; it must not submit the step.
    event.preventDefault();
    commit();
  };

  const tones = TONES[tone];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <label id={labelId} htmlFor={inputId} className="text-body-md font-medium text-fg">
          {label}
        </label>
        <span aria-live="polite" className="text-caption text-fg-tertiary tabular-nums">
          {counter}
        </span>
      </div>

      <div className="flex w-full items-center gap-2">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          maxLength={CHIP_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="done"
          disabled={disabled}
          aria-describedby={description ? descriptionId : undefined}
          className={cn(
            'h-12 min-w-0 flex-1 rounded-md border border-line bg-subtle px-4 text-body-md text-fg outline-none placeholder:text-fg-tertiary md:h-11',
            'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
            'focus:border-focus focus:bg-surface focus:shadow-focus disabled:cursor-not-allowed',
          )}
        />
        <Button variant="secondary" onClick={commit} disabled={disabled} aria-label={addLabel}>
          {addText}
        </Button>
      </div>

      {values.length > 0 ? (
        <ul ref={listRef} aria-labelledby={labelId} className="flex flex-wrap gap-2">
          {values.map((value, index) => (
            <li
              key={chipKey(value)}
              className={cn(
                'inline-flex max-w-full items-center gap-1 rounded-full border px-4 py-3 md:py-2',
                tones.chip,
                added.has(chipKey(value)) && 'animate-pop',
              )}
            >
              <span className="min-w-0 truncate text-body-md font-medium text-fg">{value}</span>
              <button
                type="button"
                data-chip-remove
                onClick={() => remove(index)}
                disabled={disabled}
                aria-label={removeLabel(value)}
                className={cn(
                  // A 14px glyph with a larger invisible hit area, mostly to its right.
                  'relative grid size-3.5 shrink-0 cursor-pointer place-items-center rounded-full',
                  "after:absolute after:-inset-y-4 after:-right-4 after:-left-1 after:content-[''] md:after:-inset-y-3",
                  'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed',
                )}
              >
                <Image src={tones.icon} alt="" width={14} height={14} unoptimized />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {description ? (
        <p id={descriptionId} className="text-caption text-fg-tertiary">
          {description}
        </p>
      ) : null}
    </div>
  );
}
