'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ROUTES } from '@/constants/routes';

import { ALT_MAX, type DraftMedia } from './composer-model';
import { MediaThumb } from './media-tiles';

type DescribeDialogProps = {
  item: DraftMedia | null;
  index: number;
  onSave: (alt: string) => void;
  onCancel: () => void;
};

/**
 * Describe photo (design 20B · Feed, New post, describe photo): the photo, a 250 character
 * description for screen readers, Cancel and Save. A popup on tablet and desktop, a sheet
 * on phones.
 */
export function DescribeDialog({ item, index, onSave, onCancel }: DescribeDialogProps) {
  const t = useTranslations('Feed.Composer');
  const titleId = useId();
  const bodyId = useId();
  const fieldId = useId();
  const [alt, setAlt] = useState(item?.alt ?? '');
  const kind = item?.kind ?? 'photo';

  return (
    <Dialog
      open={!!item}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      isSheetOnPhone
    >
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-h4 font-semibold text-fg">
          {t('describe.title', { kind, index })}
        </h2>
        <p id={bodyId} className="text-body-sm text-fg-secondary">
          {t('describe.body', { kind })}
        </p>
      </div>
      {item ? (
        <div className="aspect-[16/10] overflow-hidden rounded-lg bg-subtle">
          <MediaThumb item={item} />
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId} className="sr-only">
          {t('describe.label')}
        </label>
        <textarea
          id={fieldId}
          data-autofocus
          value={alt}
          maxLength={ALT_MAX}
          rows={3}
          onChange={(event) => setAlt(event.target.value)}
          placeholder={t('describe.placeholder')}
          className="w-full resize-none rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-body-md text-fg outline-none placeholder:text-fg-tertiary focus:border-line-brand focus:shadow-focus"
        />
        <p className="text-right text-caption text-fg-tertiary" aria-live="polite">
          {t('counter', { count: alt.length, max: ALT_MAX })}
        </p>
      </div>
      <DialogActions>
        <Button variant="secondary" size="md" onClick={onCancel} className="max-md:hidden">
          {t('cancel')}
        </Button>
        <Button size="md" onClick={() => onSave(alt.trim())} className="max-md:h-12">
          {t('describe.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

type DiscardDialogProps = {
  open: boolean;
  title: string;
  body: string;
  keepLabel: string;
  discardLabel: string;
  onKeep: () => void;
  onDiscard: () => void;
};

/** "Discard this post?": asked before closing a post or reel with changes. */
export function DiscardDialog({
  open,
  title,
  body,
  keepLabel,
  discardLabel,
  onKeep,
  onDiscard,
}: DiscardDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  return (
    <Dialog open={open} labelledBy={titleId} describedBy={bodyId} onDismiss={onKeep} isAlert>
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-h4 font-semibold text-fg">
          {title}
        </h2>
        <p id={bodyId} className="text-body-sm text-fg-secondary">
          {body}
        </p>
      </div>
      <DialogActions>
        <Button variant="secondary" size="md" onClick={onKeep} data-autofocus>
          {keepLabel}
        </Button>
        <Button variant="danger" size="md" onClick={onDiscard}>
          {discardLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

type BlockedDialogProps = {
  open: boolean;
  reason: 'verifyEmail' | 'cantPost';
  onClose: () => void;
  onClosed: () => void;
};

/**
 * Why you can't post: your email isn't verified yet, or posting is paused on your account.
 * Reading, liking and commenting still work.
 */
export function BlockedDialog({ open, reason, onClose, onClosed }: BlockedDialogProps) {
  const t = useTranslations('Feed.Composer.blocked');
  const titleId = useId();
  const bodyId = useId();
  const isVerify = reason === 'verifyEmail';
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onClose}
      onClosed={onClosed}
    >
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-h4 font-semibold text-fg">
          {isVerify ? t('verifyTitle') : t('cantTitle')}
        </h2>
        <p id={bodyId} className="text-body-sm text-fg-secondary">
          {isVerify ? t('verifyBody') : t('cantBody')}
        </p>
      </div>
      <DialogActions>
        <Button variant="secondary" size="md" onClick={onClose} data-autofocus>
          {t('ok')}
        </Button>
        <Link
          href={isVerify ? ROUTES.verifyEmail : ROUTES.help}
          className={buttonVariants({ size: 'md' })}
          onClick={onClose}
        >
          {isVerify ? t('verifyAction') : t('cantAction')}
        </Link>
      </DialogActions>
    </Dialog>
  );
}
