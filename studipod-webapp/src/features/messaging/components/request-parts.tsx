'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { Person } from '../lib/sample-messages';

type RequestBarProps = {
  person: Person;
  /** An answer is on its way: the buttons wait. */
  isBusy: boolean;
  onAccept: () => void;
  onDelete: (alsoBlock: boolean) => void;
};

/**
 * Where the composer goes for a message request you received: who it's from, that they
 * aren't a partner, and Accept, Delete or Block. Delete and Block ask first; the sender is
 * never told. Phones: pinned to the bottom like the composer.
 */
export function RequestBar({ person, isBusy, onAccept, onDelete }: RequestBarProps) {
  const t = useTranslations('Messages.request');
  const [confirm, setConfirm] = useState<'delete' | 'block' | null>(null);

  return (
    <>
      <div
        role="region"
        aria-label={t('title', { name: person.name })}
        className={cn(
          'flex animate-enter flex-col gap-3 border-t border-line bg-surface px-4 py-3 md:px-5 md:py-4',
          'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:pb-[calc(12px+env(safe-area-inset-bottom))]',
        )}
      >
        <div className="flex flex-col gap-0.5">
          <p className="text-body-md font-semibold text-fg">{t('title', { name: person.name })}</p>
          <p className="text-body-sm text-fg-secondary">
            {t('body', { firstName: person.firstName })}
          </p>
        </div>
        <div className="flex gap-2 md:justify-end">
          <Button
            variant="secondary"
            size="md"
            disabled={isBusy}
            onClick={() => setConfirm('block')}
            className="flex-1 text-danger-fg max-md:h-12 md:flex-none"
          >
            {t('block')}
          </Button>
          <Button
            variant="secondary"
            size="md"
            disabled={isBusy}
            onClick={() => setConfirm('delete')}
            className="flex-1 max-md:h-12 md:flex-none"
          >
            {t('delete')}
          </Button>
          <Button
            size="md"
            disabled={isBusy}
            onClick={onAccept}
            className="flex-1 max-md:h-12 md:flex-none"
          >
            {t('accept')}
          </Button>
        </div>
      </div>
      <ConfirmRequestDialog
        kind={confirm}
        person={person}
        onCancel={() => setConfirm(null)}
        onConfirm={(kind) => {
          setConfirm(null);
          onDelete(kind === 'block');
        }}
      />
    </>
  );
}

type ConfirmRequestDialogProps = {
  kind: 'delete' | 'block' | null;
  person: Person;
  onCancel: () => void;
  onConfirm: (kind: 'delete' | 'block') => void;
};

/** "Delete this message request?" or "Delete and block …?", Cancel focused. */
function ConfirmRequestDialog({ kind, person, onCancel, onConfirm }: ConfirmRequestDialogProps) {
  const t = useTranslations('Messages.request');
  const tm = useTranslations('Messages');
  const titleId = useId();
  const bodyId = useId();
  // Keep the words while the popup closes.
  const [shown, setShown] = useState(kind);
  if (kind && kind !== shown) setShown(kind);
  const isBlock = shown === 'block';

  return (
    <Dialog
      open={kind !== null}
      isAlert
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
    >
      {shown ? (
        <>
          <div className="flex flex-col gap-2">
            <span
              aria-hidden
              className="mb-3 grid size-11 animate-pop place-items-center rounded-full bg-danger-bg text-icon-danger"
            >
              <ShellIcon name={isBlock ? 'alert' : 'trash'} size={22} />
            </span>
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {isBlock ? t('blockTitle', { name: person.name }) : t('deleteTitle')}
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {isBlock
                ? t('blockBody', { firstName: person.firstName })
                : t('deleteBody', { firstName: person.firstName })}
            </p>
          </div>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              onClick={onCancel}
              data-autofocus
              className="max-md:h-12"
            >
              {tm('cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => onConfirm(shown)}
              className="max-md:h-12"
            >
              {isBlock ? t('blockConfirm') : t('deleteConfirm')}
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}

/** A message request you opened and haven't sent: one message, then they choose. */
export function RequestDraftIntro({ person }: { person: Person }) {
  const t = useTranslations('Messages.request');
  return (
    <div className="m-auto flex max-w-[420px] animate-pop flex-col items-center gap-3 py-8 text-center">
      <span
        aria-hidden
        className="grid size-[52px] place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="mail" size={22} />
      </span>
      <h2 className="text-h4 font-semibold text-fg">{t('draftTitle', { name: person.name })}</h2>
      <p className="text-body-sm text-fg-secondary">
        {t('draftBody', { firstName: person.firstName })}
      </p>
    </div>
  );
}
