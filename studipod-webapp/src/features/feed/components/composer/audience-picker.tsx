'use client';

import { Deferred } from '@/components/ui/deferred';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useAudienceCopy } from './audience-copy';
import { ChoiceMenu, type ChoiceItem } from './choice-menu';
import { joinExams, type AudienceChoice } from './composer-model';
import { ExamsDialog } from './exams-dialog';

type AudiencePickerProps = {
  choice: AudienceChoice;
  onChange: (choice: AudienceChoice) => void;
  /** Opens with the menu or Choose exams showing (`?composer=` states). */
  initialPanel?: 'menu' | 'exams';
  /** `pill`: the bordered pill under your name. `row`: a phone settings row (New reel details). */
  appearance?: 'pill' | 'row';
  rowLabel?: string;
};

/**
 * Who can see it (design 20B · Feed, New post, who can see it): Exam candidates (the
 * default, then Choose exams), My study partners, or Everyone on StudiPod.
 */
export function AudiencePicker({
  choice,
  onChange,
  initialPanel,
  appearance = 'pill',
  rowLabel,
}: AudiencePickerProps) {
  const t = useTranslations('Feed.Composer');
  const copy = useAudienceCopy(choice);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<'menu' | 'exams' | null>(initialPanel ?? null);
  const [examsKey, setExamsKey] = useState(0);
  const examsList = joinExams(choice.exams);

  const items: ChoiceItem[] = [
    {
      id: 'exam',
      icon: 'users',
      title: t('audience.exam'),
      body: t('audience.examBody', { exams: examsList }),
      isSelected: choice.audience === 'exam',
    },
    {
      id: 'partners',
      icon: 'user',
      title: t('audience.partners'),
      body: t('audience.partnersBody'),
      isSelected: choice.audience === 'partners',
    },
    {
      id: 'everyone',
      icon: 'globe',
      title: t('audience.everyone'),
      body: t('audience.everyoneBody'),
      isSelected: choice.audience === 'everyone',
    },
  ];

  const select = (id: string) => {
    if (id === 'exam') {
      setExamsKey((key) => key + 1);
      setPanel('exams');
      return;
    }
    onChange({ ...choice, audience: id === 'partners' ? 'partners' : 'everyone' });
    setPanel(null);
    anchorRef.current?.focus();
  };

  const isRow = appearance === 'row';

  return (
    <div className="relative">
      <button
        ref={anchorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={panel === 'menu'}
        aria-label={t('whoCanSeeLabel', { audience: copy.pill })}
        onClick={() => setPanel(panel === 'menu' ? null : 'menu')}
        className={cn(
          'cursor-pointer transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
          isRow
            ? 'flex h-14 w-full items-center gap-3 border-b border-line text-left'
            : 'inline-flex h-[26px] items-center gap-1.5 rounded-full border border-line-strong bg-surface px-2 text-caption font-medium text-fg hover:bg-subtle aria-expanded:border-line-brand aria-expanded:bg-brand-soft',
        )}
      >
        <ShellIcon
          name={isRow ? 'users' : copy.icon}
          size={isRow ? 20 : 14}
          className="text-icon-strong"
        />
        {isRow ? <span className="flex-1 text-body-md font-medium text-fg">{rowLabel}</span> : null}
        <span className={cn(isRow && 'text-body-sm text-fg-secondary')}>{copy.pill}</span>
        <ShellIcon
          name={isRow ? 'chev-right' : 'chev'}
          size={isRow ? 18 : 14}
          className="text-icon"
        />
      </button>
      {/* The menu and Exams popup mount a frame after the composer, so it opens at once. */}
      <Deferred>
        <ChoiceMenu
          open={panel === 'menu'}
          title={t('audience.menuTitle')}
          items={items}
          onSelect={select}
          onClose={() => setPanel(null)}
          anchorRef={anchorRef}
          className={cn('top-full mt-2', isRow ? 'right-0' : 'left-0')}
        />
        <ExamsDialog
          key={examsKey}
          open={panel === 'exams'}
          selected={choice.exams}
          onCancel={() => {
            setPanel(null);
            anchorRef.current?.focus();
          }}
          onDone={(exams) => {
            onChange({ audience: 'exam', exams });
            setPanel(null);
            anchorRef.current?.focus();
          }}
        />
      </Deferred>
    </div>
  );
}
