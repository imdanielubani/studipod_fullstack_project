'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { handleMenuKeyDown, useDropdown } from '@/features/app-shell/hooks/use-dropdown';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { examHref } from '../lib/routes';
import type { MyExam } from '../api';

type ExamActionsProps = {
  exam: Pick<MyExam, 'id' | 'name'>;
  /** The last exam can't be removed, so its menu only has View details. */
  canRemove: boolean;
  onRemove: () => void;
  className?: string;
};

const ITEM = cn(
  'flex w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-body-md font-medium',
  'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none',
);

/**
 * The card's More button (design "Actions menu"). Tablet and desktop: a 260px menu under
 * the button (arrow keys move between items, Escape closes it). Phones: a bottom sheet
 * titled with the exam. Remove exam is missing when this is the only exam.
 */
export function ExamActions({ exam, canRemove, onRemove, className }: ExamActionsProps) {
  const t = useTranslations('Exams');
  const isTabletUp = useMediaQuery(TABLET_UP);
  const { isOpen, toggle, close, triggerRef, panelRef, panelId } = useDropdown();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const sheetTitleId = useId();
  // Phones: the remove popup opens once the sheet has gone, never two modals at once.
  const removeAfterSheet = useRef(false);
  // The menu belongs to tablet and desktop; crossing to a phone width hides it.
  const isMenuOpen = isOpen && isTabletUp;

  // Focus the first item when the menu opens, as a menu should.
  useEffect(() => {
    if (isMenuOpen) panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [isMenuOpen, panelRef]);

  const open = () => (isTabletUp ? toggle() : setIsSheetOpen(true));
  const remove = () => {
    if (isSheetOpen) {
      removeAfterSheet.current = true;
      setIsSheetOpen(false);
      return;
    }
    close();
    onRemove();
  };

  const onSheetClosed = () => {
    if (!removeAfterSheet.current) return;
    removeAfterSheet.current = false;
    onRemove();
  };

  return (
    <div className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        data-exam-more={exam.id}
        onClick={open}
        aria-label={t('actions', { exam: exam.name })}
        aria-haspopup={isTabletUp ? 'menu' : 'dialog'}
        aria-expanded={isTabletUp ? isMenuOpen : isSheetOpen}
        aria-controls={isMenuOpen ? panelId : undefined}
        className={cn(
          'grid size-11 cursor-pointer place-items-center rounded-md text-icon-strong md:size-8 md:border md:border-line-strong md:bg-surface',
          'transition-[background-color,transform] duration-150 ease-out hover:bg-subtle active:scale-[0.97]',
          'focus-visible:shadow-focus focus-visible:outline-none',
        )}
      >
        <ShellIcon name="more" size={18} />
      </button>

      {isMenuOpen ? (
        <div
          ref={panelRef}
          id={panelId}
          role="menu"
          aria-label={t('actions', { exam: exam.name })}
          onKeyDown={handleMenuKeyDown}
          className="absolute top-full right-0 z-20 mt-2 flex w-[260px] origin-top-right animate-pop flex-col gap-0.5 rounded-lg border border-line bg-surface p-2 shadow-elevation-md"
        >
          <Link
            role="menuitem"
            href={examHref(exam.id)}
            onClick={() => close()}
            className={cn(ITEM, 'py-2 text-fg')}
          >
            <ShellIcon name="book" size={18} className="text-icon-strong" />
            {t('viewDetails')}
          </Link>
          {canRemove ? (
            <>
              <span aria-hidden className="my-0.5 h-px bg-line" />
              <button
                role="menuitem"
                type="button"
                onClick={remove}
                className={cn(ITEM, 'py-2 text-danger-fg')}
              >
                <ShellIcon name="trash" size={18} className="text-icon-danger" />
                {t('removeExam')}
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <Dialog
        isSheetOnPhone
        open={isSheetOpen}
        labelledBy={sheetTitleId}
        onDismiss={() => setIsSheetOpen(false)}
        onClosed={onSheetClosed}
        contentClassName="gap-2 pb-[max(24px,env(safe-area-inset-bottom))]"
      >
        <h2 id={sheetTitleId} className="py-2 text-h4 font-semibold text-fg">
          {exam.name}
        </h2>
        <Link
          href={examHref(exam.id)}
          onClick={() => setIsSheetOpen(false)}
          className={cn(ITEM, '-mx-3 h-12 w-auto text-fg')}
        >
          <ShellIcon name="book" size={20} className="text-icon-strong" />
          {t('viewDetails')}
        </Link>
        {canRemove ? (
          <button
            type="button"
            onClick={remove}
            className={cn(ITEM, '-mx-3 h-12 w-auto text-danger-fg')}
          >
            <ShellIcon name="trash" size={20} className="text-icon-danger" />
            {t('removeExam')}
          </button>
        ) : null}
      </Dialog>
    </div>
  );
}
