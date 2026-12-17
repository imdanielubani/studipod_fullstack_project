'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { filterExams } from './people-logic';
import { useSuggestionExams } from './people-store';

const OVERLINE = 'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';
const ICON_BUTTON =
  'grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none';

type EditExamsDialogProps = { open: boolean; onClose: () => void };

/**
 * Edit my exams (design "Suggested for you, edit my exams"): a popup on tablet and desktop,
 * a bottom sheet on phones. Tick the exams to be matched with people preparing for them;
 * "N on your profile" opens My exams. Save keeps the choice for this visit.
 */
export function EditExamsDialog({ open, onClose }: EditExamsDialogProps) {
  const titleId = useId();
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      isSheetOnPhone
      className="md:w-[600px]"
    >
      {open ? <EditExamsBody titleId={titleId} onClose={onClose} /> : null}
    </Dialog>
  );
}

function EditExamsBody({ titleId, onClose }: { titleId: string; onClose: () => void }) {
  const t = useTranslations('Feed.Suggested.EditExams');
  const saved = useSuggestionExams((state) => state.exams);
  const setExams = useSuggestionExams((state) => state.setExams);
  const [chosen, setChosen] = useState<readonly string[]>(saved);
  const [query, setQuery] = useState('');
  const searchId = useId();
  const exams = filterExams(query);

  const toggle = (name: string) =>
    setChosen((current) =>
      current.includes(name) ? current.filter((entry) => entry !== name) : [...current, name],
    );
  const save = () => {
    setExams(chosen);
    notify.success({
      id: 'feed-edit-exams',
      title: t('savedTitle'),
      description: t('savedBody', { count: chosen.length }),
      dismissLabel: t('close'),
    });
    onClose();
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('back')}
          className={cn(ICON_BUTTON, '-ml-2')}
        >
          <ShellIcon name="chev-left" size={18} />
        </button>
        <h2 id={titleId} className="min-w-0 flex-1 text-h4 font-semibold text-fg">
          {t('title')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className={cn(ICON_BUTTON, 'hidden md:grid')}
        >
          <ShellIcon name="x" size={18} />
        </button>
      </div>
      <p className="-mt-1 text-body-sm text-fg-secondary">{t('body')}</p>

      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          {t('search')}
        </label>
        <ShellIcon
          name="search"
          size={18}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-icon"
        />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('search')}
          autoComplete="off"
          className="h-11 w-full rounded-[10px] border border-line bg-surface pr-3 pl-10 text-body-md text-fg placeholder:text-fg-tertiary focus-visible:border-line-brand focus-visible:shadow-focus focus-visible:outline-none md:h-[42px]"
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <p className={OVERLINE}>{t('allExams')}</p>
          <Link
            href={SHELL_ROUTES.myExams}
            aria-label={t('onProfileLabel', { count: chosen.length })}
            className="rounded-sm text-caption font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('onProfile', { count: chosen.length })}
          </Link>
        </div>
        <ExamList exams={exams} chosen={chosen} query={query} onToggle={toggle} />
        {exams.length > 0 ? (
          <p className="text-caption text-fg-tertiary">{t('scrollHint')}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <p aria-live="polite" className="min-w-0 flex-1 text-body-sm text-fg-secondary">
          {t('count', { count: chosen.length })}
        </p>
        <Button variant="secondary" size="md" onClick={onClose} className="max-md:hidden">
          {t('cancel')}
        </Button>
        <Button size="md" onClick={save}>
          {t('save')}
        </Button>
      </div>
    </>
  );
}

type ExamListProps = {
  exams: ReturnType<typeof filterExams>;
  chosen: readonly string[];
  query: string;
  onToggle: (name: string) => void;
};

function ExamList({ exams, chosen, query, onToggle }: ExamListProps) {
  const t = useTranslations('Feed.Suggested.EditExams');
  if (exams.length === 0) {
    return (
      <p className="animate-fade-in rounded-xl border border-line px-4 py-6 text-center text-body-sm text-fg-secondary">
        {t('noMatch', { query: query.trim() })}
      </p>
    );
  }
  return (
    <ul className="scrollbar-none max-h-[min(440px,calc(100dvh-380px))] overflow-y-auto rounded-xl border border-line">
      {exams.map((exam) => (
        <li key={exam.name} className="border-line px-4 py-[12.5px] not-first:border-t">
          <Checkbox
            checked={chosen.includes(exam.name)}
            onChange={() => onToggle(exam.name)}
            label={
              <span className="flex flex-col">
                <span className="text-body-md font-medium text-fg">{exam.name}</span>
                <span className="text-caption text-fg-tertiary">
                  {t('candidates', { count: exam.candidates })}
                </span>
              </span>
            }
          />
        </li>
      ))}
    </ul>
  );
}
