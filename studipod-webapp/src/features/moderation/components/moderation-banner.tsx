'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Banner } from '@/features/app-shell/components/shell-banner';

import type { Notice } from '../api';
import { unseenNotice, useAccountStanding, useMarkNoticeSeen } from '../hooks/use-moderation';
import { shortDay } from '../lib/notice-format';
import { AppealDialog } from './appeal-dialog';
import { NoticeDialog } from './notice-dialog';

/**
 * Under the top bar, once per decision: a warning, a messaging pause or a suspension
 * StudiPod made about you. See details opens the decision; closing either marks it seen.
 * `isHidden` gives way to a more urgent shell banner (offline); the dialogs still work.
 */
export function ModerationBanner({ isHidden = false }: { isHidden?: boolean }) {
  const t = useTranslations('Moderation.Banner');
  const standing = useAccountStanding();
  const markSeen = useMarkNoticeSeen();
  const [opened, setOpened] = useState<Notice | null>(null);
  const [dialog, setDialog] = useState<'notice' | 'appeal' | null>(null);
  const notice = unseenNotice(standing.data);

  const finish = (shown: Notice | null) => {
    setDialog(null);
    if (shown && shown.seenAt === null) markSeen.mutate(shown.id);
  };

  return (
    <>
      {notice && dialog === null && !isHidden ? (
        <Banner
          key={notice.id}
          kind={notice.kind === 'warn' ? 'verifyEmail' : 'minutesLow'}
          icon={notice.kind === 'warn' ? 'alert' : 'clock'}
          message={t(notice.kind, { date: notice.endsAt ? shortDay(notice.endsAt) : '' })}
          actionLabel={t('action')}
          onAction={() => {
            setOpened(notice);
            setDialog('notice');
          }}
          onDismiss={() => finish(notice)}
          dismissLabel={t('dismiss')}
        />
      ) : null}
      <NoticeDialog
        notice={opened}
        open={dialog === 'notice'}
        onClose={() => finish(opened)}
        onAppeal={() => setDialog('appeal')}
      />
      <AppealDialog notice={opened} open={dialog === 'appeal'} onClose={() => finish(opened)} />
    </>
  );
}
