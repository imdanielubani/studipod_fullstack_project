'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utilities/cn';

import type { CantCreateReason } from '../api';

type CreateGateDialogProps = {
  /** Why the candidate can't create a group; null closes the popup. */
  reason: CantCreateReason | null;
  ownedLimit: number;
  onClose: () => void;
};

const ICONS = {
  planRequired: 'sparkle',
  emailNotVerified: 'mail',
  groupLimit: 'groups',
} as const;

/**
 * Create group when the candidate can't create one yet: why, and the way forward (See plans,
 * Verify email). The button stays on the page so the feature can be found.
 */
export function CreateGateDialog({ reason, ownedLimit, onClose }: CreateGateDialogProps) {
  const t = useTranslations('Groups.gate');
  const titleId = useId();
  const bodyId = useId();
  // Keeps the words on screen while the popup fades out.
  const [shown, setShown] = useState(reason);
  if (reason && reason !== shown) setShown(reason);
  const action =
    shown === 'planRequired'
      ? { href: SHELL_ROUTES.plans, label: t('planRequiredAction') }
      : shown === 'emailNotVerified'
        ? { href: ROUTES.verifyEmail, label: t('emailNotVerifiedAction') }
        : null;

  return (
    <Dialog open={reason !== null} labelledBy={titleId} describedBy={bodyId} onDismiss={onClose}>
      {shown ? (
        <>
          <span
            aria-hidden
            className="grid size-14 animate-pop place-items-center rounded-full bg-brand-soft text-icon-brand motion-reduce:animate-fade-in"
          >
            <ShellIcon name={ICONS[shown]} size={28} />
          </span>
          <div className="flex flex-col gap-2">
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {t(`${shown}Title`, { limit: ownedLimit })}
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {t(`${shown}Body`)}
            </p>
          </div>
          <DialogActions>
            <Button
              variant={action ? 'secondary' : 'primary'}
              size="md"
              onClick={onClose}
              className="max-md:h-12"
            >
              {t('close')}
            </Button>
            {action ? (
              <Link
                href={action.href}
                className={cn(buttonVariants({ size: 'md' }), 'w-full max-md:h-12 md:w-auto')}
              >
                {action.label}
              </Link>
            ) : null}
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}
