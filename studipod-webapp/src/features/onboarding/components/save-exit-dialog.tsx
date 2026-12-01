'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { IconBadge } from '@/components/ui/icon-badge';
import { ROUTES } from '@/constants/routes';

/**
 * "Save and finish later?" (design: Save & exit popup / sheet). Every step is saved when the
 * candidate presses Continue, so leaving keeps everything up to the last completed step.
 * Tablet and desktop: 460px popup with the save badge. Phones: sheet without the badge and
 * with the shorter body, Save & exit first.
 */
export function SaveExitDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Onboarding.SaveExit');
  const router = useRouter();

  return (
    <Dialog
      open={open}
      labelledBy="save-exit-title"
      describedBy="save-exit-body"
      onDismiss={onClose}
      className="md:w-[460px]"
      contentClassName="pb-[max(32px,env(safe-area-inset-bottom))] md:pb-6"
    >
      <IconBadge
        icon="/icons/onboarding/save-22-brand.svg"
        size="sm"
        tone="brand"
        className="hidden md:grid"
      />
      <div className="flex flex-col gap-2">
        <h2 id="save-exit-title" className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id="save-exit-body" className="text-body-md text-fg-secondary">
          <span className="hidden md:inline">{t('body')}</span>
          <span className="md:hidden">{t('bodyShort')}</span>
        </p>
      </div>
      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          {t('keepGoing')}
        </Button>
        <Button onClick={() => router.push(ROUTES.home)}>{t('confirm')}</Button>
      </DialogActions>
    </Dialog>
  );
}
