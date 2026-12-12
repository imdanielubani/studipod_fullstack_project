'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { DialogActions } from '@/components/ui/dialog';
import { Popup } from '@/features/settings/components/dialogs/popup';
import { HELP_CONTACT } from '@/features/settings/lib/help-articles';

import type { Notice } from '../api';
import { longDay } from '../lib/notice-format';

type NoticeDialogProps = {
  notice: Notice | null;
  open: boolean;
  onClose: () => void;
  onAppeal: () => void;
};

/**
 * A decision about you, in full: what happened, the reason, when it ends and until when it
 * can be appealed. Never says who reported you.
 */
export function NoticeDialog({ notice, open, onClose, onAppeal }: NoticeDialogProps) {
  const t = useTranslations('Moderation');
  return (
    <Popup
      open={open}
      title={notice ? t(`Notice.title.${notice.kind}`) : ''}
      description={notice ? t(`Notice.intro.${notice.kind}`) : undefined}
      onDismiss={onClose}
      width="lg"
    >
      {notice ? <NoticeFacts notice={notice} /> : null}
      <DialogActions>
        <Button
          variant={notice?.canAppeal ? 'secondary' : 'primary'}
          size="md"
          onClick={onClose}
          data-autofocus
          className="max-md:h-11"
        >
          {t('Notice.close')}
        </Button>
        {notice?.canAppeal ? (
          <Button size="md" onClick={onAppeal} aria-haspopup="dialog" className="max-md:h-11">
            {t('Notice.appeal')}
          </Button>
        ) : null}
      </DialogActions>
    </Popup>
  );
}

function NoticeFacts({ notice }: { notice: Notice }) {
  const t = useTranslations('Moderation');
  const rows: { label: string; value: string }[] = [
    { label: t('Notice.reason'), value: t(`reasons.${notice.reasonCategory}`) },
    { label: t('Notice.decided'), value: longDay(notice.createdAt) },
    ...(notice.endsAt ? [{ label: t('Notice.ends'), value: longDay(notice.endsAt) }] : []),
    ...(notice.canAppeal ? [{ label: t('Notice.appealBy'), value: longDay(notice.appealBy) }] : []),
  ];
  const appealLine = (() => {
    if (notice.isChanged) return t('Notice.appealChanged');
    if (notice.appeal?.status === 'waiting') {
      return t('Notice.appealWaiting', { date: longDay(notice.appeal.createdAt) });
    }
    if (notice.appeal?.status === 'kept') return t('Notice.appealKept');
    if (notice.appeal?.status === 'changed') return t('Notice.appealChanged');
    return notice.canAppeal ? null : t('Notice.appealClosed');
  })();
  return (
    <div className="flex animate-enter flex-col gap-4">
      <dl className="flex flex-col rounded-xl border border-line bg-canvas px-4">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-baseline justify-between gap-4 border-line py-3 not-first:border-t"
          >
            <dt className="text-body-sm text-fg-secondary">{row.label}</dt>
            <dd className="text-right text-body-sm font-medium text-fg">{row.value}</dd>
          </div>
        ))}
      </dl>
      {appealLine ? <p className="text-body-sm text-fg-secondary">{appealLine}</p> : null}
      <p className="text-body-sm text-fg-tertiary">{t('Notice.privacy')}</p>
      <p className="text-body-sm text-fg-secondary">
        {t('Notice.questions')}{' '}
        <Link href={HELP_CONTACT} className="font-medium text-link hover:underline">
          {t('Notice.contactSupport')}
        </Link>
      </p>
    </div>
  );
}
