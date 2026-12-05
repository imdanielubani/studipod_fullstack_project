'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utilities/cn';

import type { YearMonth } from './exam-days-utils';
import { useExamDayFormat } from './use-exam-days-format';

const MONTH_INDEXES = Array.from({ length: 12 }, (_, index) => index);
const COLUMNS = 3;

type MonthYearPickerProps = {
  open: boolean;
  /** Popover on tablet and desktop, bottom sheet on phones. */
  isWide: boolean;
  value: YearMonth;
  onChoose: (value: YearMonth) => void;
  onClose: () => void;
  /** The month button: clicks on it are not "outside", and focus returns to it. */
  anchorRef: RefObject<HTMLButtonElement | null>;
};

/**
 * Month & year picker (design 2.4). Tablet and desktop: a 280px popover over the calendar
 * with small borderless year arrows. Phones: a "Choose month and year" sheet with larger,
 * bordered arrows and filled month tiles.
 */
export function MonthYearPicker({
  open,
  isWide,
  value,
  onChoose,
  onClose,
  anchorRef,
}: MonthYearPickerProps) {
  const t = useTranslations('Onboarding.ExamDays');
  const titleId = useId();
  const [year, setYear] = useState(value.year);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setYear(value.year);
  }

  const close = () => {
    onClose();
    anchorRef.current?.focus();
  };

  if (!isWide) {
    return (
      <Dialog
        isSheetOnPhone
        open={open}
        labelledBy={titleId}
        onDismiss={close}
        className="rounded-t-[20px] shadow-none"
        contentClassName="gap-3.5 px-4 pb-[max(32px,env(safe-area-inset-bottom))]"
      >
        <div className="flex h-6 items-center justify-between">
          <h2 id={titleId} className="text-h4 font-semibold text-fg">
            {t('monthSheetTitle')}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={t('close')}
            className="-m-2.5 grid size-10 cursor-pointer place-items-center rounded-md focus-visible:shadow-focus focus-visible:outline-none"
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
        {open ? (
          <PickerBody
            isWide={false}
            year={year}
            onYearChange={setYear}
            value={value}
            onChoose={(month) => {
              onChoose({ year, month });
              close();
            }}
            labelledBy={titleId}
          />
        ) : null}
      </Dialog>
    );
  }

  if (!open) return null;
  return (
    <Popover onClose={onClose} anchorRef={anchorRef} label={t('monthPickerLabel')}>
      <PickerBody
        isWide
        year={year}
        onYearChange={setYear}
        value={value}
        onChoose={(month) => {
          onChoose({ year, month });
          close();
        }}
      />
    </Popover>
  );
}

function Popover({
  onClose,
  anchorRef,
  label,
  children,
}: {
  onClose: () => void;
  anchorRef: RefObject<HTMLButtonElement | null>;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [anchorRef, onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
        anchorRef.current?.focus();
      }}
      className={cn(
        'absolute z-30 flex w-[280px] animate-fade-in flex-col gap-2.5 rounded-lg border border-line bg-surface p-3 shadow-elevation-lg',
        // Tablet: centred under the month button. Desktop: over the weekday row and grid.
        'top-[52px] left-1/2 -translate-x-1/2 lg:top-[79px] lg:left-[13px] lg:translate-x-0',
      )}
    >
      {children}
    </div>
  );
}

type PickerBodyProps = {
  isWide: boolean;
  year: number;
  onYearChange: (year: number) => void;
  value: YearMonth;
  onChoose: (month: number) => void;
  labelledBy?: string;
};

function PickerBody({ isWide, year, onYearChange, value, onChoose, labelledBy }: PickerBodyProps) {
  const t = useTranslations('Onboarding.ExamDays');
  const { monthShort } = useExamDayFormat();
  const gridRef = useRef<HTMLDivElement>(null);
  const isViewYear = year === value.year;
  const [active, setActive] = useState(isViewYear ? value.month : 0);

  // Start on the month on screen, so Enter keeps it and arrows move from it.
  useEffect(() => {
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-month="${active}"]`)?.focus();
    // Only when the picker opens; later moves focus below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -COLUMNS,
      ArrowDown: COLUMNS,
    };
    const by = moves[event.key];
    if (by === undefined) return;
    event.preventDefault();
    const next = active + by;
    if (next < 0 || next > 11) return;
    setActive(next);
    // Every tile is already on screen, so focus can move straight away.
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-month="${next}"]`)?.focus();
  };

  const arrow = cn(
    'grid cursor-pointer place-items-center rounded-md transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none',
    isWide ? 'size-7' : 'size-9 border border-line',
  );
  const iconSize = isWide ? 16 : 18;

  return (
    <>
      <div className={cn('flex items-center justify-between', isWide ? 'h-7' : 'h-9')}>
        <button
          type="button"
          className={arrow}
          aria-label={t('previousYear')}
          onClick={() => onYearChange(year - 1)}
        >
          <Image
            src="/icons/onboarding/chevron-left-24-default.svg"
            alt=""
            width={iconSize}
            height={iconSize}
            unoptimized
          />
        </button>
        <span aria-live="polite" className="text-body-md font-medium text-fg">
          {year}
        </span>
        <button
          type="button"
          className={arrow}
          aria-label={t('nextYear')}
          onClick={() => onYearChange(year + 1)}
        >
          <Image
            src="/icons/onboarding/chevron-right-24-default.svg"
            alt=""
            width={iconSize}
            height={iconSize}
            unoptimized
          />
        </button>
      </div>
      <div
        ref={gridRef}
        role="group"
        aria-labelledby={labelledBy}
        onKeyDown={onKeyDown}
        className={cn('grid grid-cols-3 gap-x-2', isWide ? 'gap-y-2.5' : 'gap-y-3.5')}
      >
        {MONTH_INDEXES.map((month) => {
          const isSelected = isViewYear && month === value.month;
          return (
            <button
              key={month}
              type="button"
              data-month={month}
              data-autofocus={month === active ? '' : undefined}
              tabIndex={month === active ? 0 : -1}
              aria-pressed={isSelected}
              onClick={() => onChoose(month)}
              className={cn(
                'cursor-pointer text-body-sm transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
                isWide ? 'rounded-md py-2' : 'rounded-[10px] py-3',
                isSelected
                  ? 'bg-action-primary font-medium text-on-brand'
                  : cn('text-fg hover:bg-subtle', !isWide && 'bg-subtle hover:bg-line'),
              )}
            >
              {monthShort(month)}
            </button>
          );
        })}
      </div>
    </>
  );
}
