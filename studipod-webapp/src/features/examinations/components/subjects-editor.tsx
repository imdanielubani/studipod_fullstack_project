'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ChipInput } from '@/features/onboarding/components/subjects/chip-input';

import type { MyExam } from '../api';

type SubjectsEditorProps = {
  exam: Pick<MyExam, 'name' | 'subjects' | 'weakAreas'>;
  /** Saving is under way: Save changes waits. */
  isSaving: boolean;
  /** Why the last save failed; the edits stay so Save can be tried again. */
  error: string | null;
  onSave: (subjects: readonly string[], weakAreas: readonly string[]) => void;
};

/**
 * Subjects & topics tab (design "Subjects & weak areas"): the same two tag lists as
 * onboarding step 5, blue subjects and rose weak areas, then Save changes. Phones keep Save
 * in a bar stuck to the bottom of the screen.
 */
export function SubjectsEditor({ exam, isSaving, error, onSave }: SubjectsEditorProps) {
  const t = useTranslations('Exams.detail');
  const tChips = useTranslations('Onboarding.Subjects');
  const titleId = useId();
  const [subjects, setSubjects] = useState<readonly string[]>(exam.subjects);
  const [weakAreas, setWeakAreas] = useState<readonly string[]>(exam.weakAreas);
  const removeLabel = (name: string) => tChips('remove', { name });

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-6 rounded-xl border border-line bg-surface p-4 md:p-6"
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-bold text-fg">
          {t('editorTitle')}
        </h2>
        <p className="text-body-md text-fg-secondary md:text-body-lg">
          <span className="md:hidden">{t('editorBodyShort')}</span>
          <span className="hidden md:inline">{t('editorBody', { exam: exam.name })}</span>
        </p>
      </div>

      <ChipInput
        tone="brand"
        label={tChips('subjectsLabel')}
        counter={tChips('counter', { count: subjects.length })}
        placeholder={tChips('subjectsPlaceholder')}
        addText={tChips('add')}
        addLabel={tChips('addSubject')}
        removeLabel={removeLabel}
        values={subjects}
        onChange={setSubjects}
      />
      <ChipInput
        tone="accent"
        label={tChips('weakAreasLabel')}
        counter={tChips('counter', { count: weakAreas.length })}
        placeholder={tChips('weakAreasPlaceholder')}
        addText={tChips('add')}
        addLabel={tChips('addWeakArea')}
        removeLabel={removeLabel}
        values={weakAreas}
        onChange={setWeakAreas}
        description={tChips('helper')}
      />

      {error ? (
        <Alert tone="danger" title={t('saveErrorTitle')} className="animate-fade-in">
          {error}
        </Alert>
      ) : null}

      <div className="sticky bottom-0 -mx-4 -mb-4 flex items-center gap-3 border-t border-line bg-surface px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:static md:m-0 md:border-0 md:bg-transparent md:p-0">
        <p className="hidden flex-1 text-body-lg text-fg-secondary md:block">{t('editorFooter')}</p>
        <Button
          size="md"
          onClick={() => onSave(subjects, weakAreas)}
          isLoading={isSaving}
          loadingLabel={t('saving')}
          className="h-12 w-full md:h-10 md:w-auto"
        >
          {t('save')}
        </Button>
      </div>
    </section>
  );
}
