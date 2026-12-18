'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { IconButton } from './composer-frame';
import { examCandidates } from './composer-model';
import { useMyExamNames } from './composer-exams';

type ExamsDialogProps = {
  open: boolean;
  selected: readonly string[];
  onDone: (exams: readonly string[]) => void;
  onCancel: () => void;
};

/**
 * "Choose exams" (design 20B · Feed, New post, choose exams): search, "All my exams", and a
 * tick list with each exam's candidates. A popup on tablet and desktop, a sheet on phones.
 * Done needs at least one exam.
 */
export function ExamsDialog({ open, selected, onDone, onCancel }: ExamsDialogProps) {
  const t = useTranslations('Feed.Composer.exams');
  const tc = useTranslations('Feed.Composer');
  const titleId = useId();
  const bodyId = useId();
  const myExams = useMyExamNames();
  const [picked, setPicked] = useState<readonly string[]>(selected);
  const [query, setQuery] = useState('');
  const total = myExams.length;
  const isAll = picked.length === total;
  const visible = myExams.filter((exam) => exam.toLowerCase().includes(query.trim().toLowerCase()));

  const toggle = (exam: string) =>
    setPicked((current) =>
      current.includes(exam)
        ? current.filter((entry) => entry !== exam)
        : myExams.filter((entry) => entry === exam || current.includes(entry)),
    );

  let status = t('selected', { count: picked.length });
  if (isAll) status = t('allSelected', { count: total });
  if (picked.length === 0) status = t('noneSelected');

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      isSheetOnPhone
      className="md:w-[600px]"
    >
      <div className="flex items-center gap-1">
        <IconButton icon="chev-left" label={t('back')} onClick={onCancel} className="-ml-2" />
        <h2 id={titleId} className="flex-1 text-h4 font-semibold text-fg">
          {t('title')}
        </h2>
        <IconButton
          icon="x"
          label={tc('close')}
          onClick={onCancel}
          className="-mr-2 max-md:hidden"
        />
      </div>
      <p id={bodyId} className="text-body-sm text-fg-secondary">
        {t('body')}
      </p>
      <label className="flex h-11 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:shadow-focus">
        <ShellIcon name="search" size={16} className="text-icon" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('search', { count: total })}
          aria-label={t('search', { count: total })}
          className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary"
        />
      </label>
      <div
        className={cn(
          'rounded-lg border px-3 py-2.5 transition-colors duration-150 ease-out',
          isAll ? 'border-line-brand bg-brand-soft' : 'border-transparent bg-subtle',
        )}
      >
        <Checkbox
          checked={isAll}
          onChange={() => setPicked(isAll ? [] : myExams)}
          label={
            <span className="flex flex-col">
              <span className="text-body-md font-medium text-fg">{t('all')}</span>
              <span className="text-caption text-fg-secondary">
                {t('allBody', { count: total })}
              </span>
            </span>
          }
        />
      </div>
      <div className="flex items-center justify-between">
        <h3 className="text-caption font-medium tracking-wide text-fg-tertiary uppercase">
          {t('yourExams')}
        </h3>
        <span className="text-caption text-link">
          {t('selectedOf', { count: picked.length, total })}
        </span>
      </div>
      {visible.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
          {visible.map((exam) => {
            const candidates = examCandidates(exam);
            return (
              <li key={exam} className="px-3 py-2.5">
                <Checkbox
                  checked={picked.includes(exam)}
                  onChange={() => toggle(exam)}
                  label={
                    <span className="flex flex-col">
                      <span className="text-body-md text-fg">{exam}</span>
                      {candidates ? (
                        <span className="text-caption text-fg-tertiary">
                          {t('candidates', { count: candidates })}
                        </span>
                      ) : null}
                    </span>
                  }
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg bg-subtle px-3 py-4 text-center text-body-sm text-fg-secondary">
          {t('noMatch', { query: query.trim() })}
        </p>
      )}
      <div className="flex items-center gap-3 border-t border-line pt-4">
        <p aria-live="polite" className="flex-1 text-body-sm text-fg-secondary">
          {status}
        </p>
        <Button variant="secondary" size="md" onClick={onCancel} className="max-md:hidden">
          {tc('cancel')}
        </Button>
        <Button size="md" disabled={picked.length === 0} onClick={() => onDone(picked)}>
          {t('done')}
        </Button>
      </div>
    </Dialog>
  );
}
