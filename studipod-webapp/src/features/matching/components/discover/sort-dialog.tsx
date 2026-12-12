'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { SortOption } from '../../api/contract';

type SortDialogProps = {
  value: SortOption;
  /** The orders offered (set on the admin dashboard). */
  options: readonly SortOption[];
  onChange: (value: SortOption) => void;
  className?: string;
};

/**
 * Phones' sort control (design "discover, sort"): a button showing the order, which opens a
 * centred "Sort by" popup with one row per order and a tick on the chosen one. Choosing a
 * row applies it and closes the popup; focus returns to the button.
 */
export function SortDialog({ value, options, onChange, className }: SortDialogProps) {
  const t = useTranslations('Partners');
  const titleId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const choose = (next: SortOption) => {
    onChange(next);
    setIsOpen(false);
  };

  return (
    <div className={className}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${t('sort.menu')}: ${t(`sort.${value}`)}`}
        className={cn(
          'flex h-11 cursor-pointer items-center gap-1 rounded-[10px] border border-line bg-surface px-3 text-body-sm',
          'transition-[background-color,border-color,transform] duration-150 ease-out hover:border-line-strong hover:bg-subtle active:scale-[0.98]',
          'focus-visible:shadow-focus focus-visible:outline-none',
          isOpen && 'border-line-strong',
        )}
      >
        <span className="truncate font-medium text-fg">{t(`sort.${value}`)}</span>
        <ShellIcon name="chev" size={16} className="shrink-0 text-icon-strong" />
      </button>

      <Dialog
        open={isOpen}
        labelledBy={titleId}
        onDismiss={() => setIsOpen(false)}
        onClosed={() => triggerRef.current?.focus()}
        contentClassName="gap-2"
      >
        <div className="flex items-center justify-between gap-3 pb-1 pl-1">
          <h2 id={titleId} className="text-h4 font-semibold text-fg">
            {t('sort.title')}
          </h2>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={t('close')}
            className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:shadow-focus focus-visible:outline-none"
          >
            <Image
              src="/icons/onboarding/x-20-tertiary.svg"
              alt=""
              width={20}
              height={20}
              unoptimized
            />
          </button>
        </div>
        <div role="radiogroup" aria-labelledby={titleId} className="flex flex-col">
          {options.map((option) => {
            const isChecked = option === value;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={isChecked}
                data-autofocus={isChecked || undefined}
                onClick={() => choose(option)}
                className={cn(
                  'flex h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-2 text-left text-body-md text-fg',
                  'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle',
                  isChecked && 'bg-brand-soft',
                )}
              >
                <span className="min-w-0 flex-1 truncate">{t(`sort.${option}`)}</span>
                {isChecked ? (
                  <ShellIcon name="check" size={18} className="shrink-0 animate-pop text-fg" />
                ) : null}
              </button>
            );
          })}
        </div>
      </Dialog>
    </div>
  );
}
