'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';

const POINTS: { id: 'partner' | 'sessions' | 'messages'; icon: ShellIconName }[] = [
  { id: 'partner', icon: 'search-user' },
  { id: 'sessions', icon: 'calendar' },
  { id: 'messages', icon: 'message' },
];

type WelcomeDialogProps = {
  open: boolean;
  firstName?: string;
  exam: string;
  onSkip: () => void;
  onStartTour: () => void;
};

/**
 * New-candidate welcome (design "new user intro (welcome)"): a centred card on every size
 * with the three things StudiPod does, Skip for now and Take a quick tour. Escape skips.
 *
 * Motion: the card fades and grows in; the tick badge pops and the three points rise in
 * one after another.
 */
export function WelcomeDialog({ open, firstName, exam, onSkip, onStartTour }: WelcomeDialogProps) {
  const t = useTranslations('Home.intro');
  const titleId = useId();
  const bodyId = useId();

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onSkip}
      isCentredOnPhone
      className="md:w-[400px]"
    >
      <span
        aria-hidden
        className="grid size-12 animate-pop place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="check-circle" size={24} />
      </span>
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg md:text-h2">
          {firstName ? t('title', { firstName }) : t('titleNoName')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body', { exam })}
        </p>
      </div>
      <ul className="flex enter-stagger flex-col gap-3">
        {POINTS.map((point) => (
          <li key={point.id} className="flex items-start gap-3">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-icon-brand"
            >
              <ShellIcon name={point.icon} size={16} />
            </span>
            <div className="flex flex-col">
              <span className="text-body-md font-medium text-fg">
                {t(`points.${point.id}.title`)}
              </span>
              <span className="text-caption text-fg-secondary">{t(`points.${point.id}.body`)}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3">
        {/* Side by side on every size, as in the design. */}
        <div className="flex gap-3 *:flex-1 md:justify-end md:*:flex-none">
          <Button variant="secondary" size="md" onClick={onSkip} className="max-md:h-11">
            {t('skip')}
          </Button>
          <Button size="md" onClick={onStartTour} data-autofocus className="max-md:h-11">
            {t('start')}
          </Button>
        </div>
        <p className="text-caption text-fg-tertiary">{t('footnote')}</p>
      </div>
    </Dialog>
  );
}
