'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Pill, SettingsCard } from '@/features/settings/components/settings-ui';
import type { SettingsPreview } from '@/features/settings/lib/sample-settings';

import type { AccountStanding as Standing, Notice, ReportUpdate } from '../api';
import { useAccountStanding, useMarkNoticeSeen } from '../hooks/use-moderation';
import { longDay, shortDay } from '../lib/notice-format';
import { AppealDialog } from './appeal-dialog';
import { NoticeDialog } from './notice-dialog';

const EMPTY_STANDING: Standing = { restriction: null, notices: [], reportUpdates: [] };

/**
 * Settings › Account standing: decisions StudiPod made about you (last 90 days) with their
 * appeal, and what happened to the reports you sent (last 30 days). Good standing when empty.
 */
export function AccountStanding({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Moderation.Standing');
  const titleId = useId();
  const query = useAccountStanding();
  const markSeen = useMarkNoticeSeen();
  const [opened, setOpened] = useState<Notice | null>(null);
  const [dialog, setDialog] = useState<'notice' | 'appeal' | null>(null);
  const isEmptyPreview = preview === 'empty';
  const standing = isEmptyPreview ? EMPTY_STANDING : (query.data ?? EMPTY_STANDING);
  const isLoading = !isEmptyPreview && query.isPending && query.fetchStatus !== 'idle';

  const open = (notice: Notice, next: 'notice' | 'appeal') => {
    setOpened(notice);
    setDialog(next);
  };
  const close = () => {
    setDialog(null);
    if (opened && opened.seenAt === null) markSeen.mutate(opened.id);
  };

  const body = (() => {
    if (!isEmptyPreview && query.isError) {
      return (
        <div
          role="alert"
          className="flex animate-enter flex-col items-center gap-3 rounded-xl bg-canvas px-4 py-8 text-center"
        >
          <p className="text-body-md font-semibold text-fg">{t('errorTitle')}</p>
          <p className="max-w-[340px] text-body-sm text-fg-secondary">{t('errorBody')}</p>
          <Button
            variant="secondary"
            size="md"
            onClick={() => void query.refetch()}
            isLoading={query.isFetching}
          >
            <ShellIcon name="refresh" size={16} />
            {t('retry')}
          </Button>
        </div>
      );
    }
    if (isLoading) {
      return (
        <div role="status" aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only">{t('loading')}</span>
          {[0, 1].map((index) => (
            <div key={index} className="flex items-center gap-3 py-2">
              <Bone className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Bone className="h-3.5 w-40" />
                <Bone className="h-2.5 w-56" />
              </div>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-6">
        {standing.notices.length === 0 ? (
          <GoodStanding />
        ) : (
          <NoticeList notices={standing.notices} now={query.dataUpdatedAt} onOpen={open} />
        )}
        <ReportUpdates updates={standing.reportUpdates} />
      </div>
    );
  })();

  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      {body}
      <NoticeDialog
        notice={opened}
        open={dialog === 'notice'}
        onClose={close}
        onAppeal={() => setDialog('appeal')}
      />
      <AppealDialog notice={opened} open={dialog === 'appeal'} onClose={close} />
    </SettingsCard>
  );
}

function GoodStanding() {
  const t = useTranslations('Moderation.Standing');
  return (
    <div className="flex animate-enter items-center gap-3 rounded-xl bg-success-bg px-4 py-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-icon-success">
        <ShellIcon name="check-circle" size={20} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-body-md font-semibold text-fg">{t('goodTitle')}</p>
        <p className="text-body-sm text-fg-secondary">{t('goodBody')}</p>
      </div>
    </div>
  );
}

function statusOf(
  notice: Notice,
  now: number,
  t: ReturnType<typeof useTranslations<'Moderation.Standing'>>,
) {
  if (notice.isChanged) return { tone: 'success', label: t('status.changed') } as const;
  if (notice.appeal) {
    const tone = notice.appeal.status === 'changed' ? 'success' : 'neutral';
    return { tone, label: t(`status.${notice.appeal.status}`) } as const;
  }
  if (notice.endsAt && Date.parse(notice.endsAt) > now) {
    return {
      tone: 'warning',
      label: t('status.active', { date: shortDay(notice.endsAt) }),
    } as const;
  }
  if (notice.endsAt) return { tone: 'neutral', label: t('status.ended') } as const;
  if (notice.canAppeal) {
    return {
      tone: 'brand',
      label: t('status.noAppeal', { date: shortDay(notice.appealBy) }),
    } as const;
  }
  return null;
}

function NoticeList({
  notices,
  now,
  onOpen,
}: {
  notices: readonly Notice[];
  /** When the list was loaded: restrictions that ended by then show as ended. */
  now: number;
  onOpen: (notice: Notice, dialog: 'notice' | 'appeal') => void;
}) {
  const t = useTranslations('Moderation.Standing');
  const tm = useTranslations('Moderation');
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="text-body-sm font-semibold text-fg-secondary">
        {t('decisions')}
      </h3>
      <ul className="flex enter-stagger flex-col">
        {notices.map((notice) => {
          const status = statusOf(notice, now, t);
          return (
            <li
              key={notice.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 border-line py-3 not-first:border-t"
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-full bg-warning-bg text-icon-warning"
              >
                <ShellIcon name={notice.kind === 'warn' ? 'alert' : 'clock'} size={18} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="flex flex-wrap items-center gap-2 text-body-md font-medium text-fg">
                  {tm(`kinds.${notice.kind}`)}
                  {status ? <Pill tone={status.tone}>{status.label}</Pill> : null}
                </p>
                <p className="text-body-sm text-fg-secondary">
                  {t('decidedOn', {
                    reason: tm(`reasons.${notice.reasonCategory}`),
                    date: longDay(notice.createdAt),
                  })}
                </p>
              </div>
              <div className="flex shrink-0 gap-2 max-sm:w-full max-sm:pl-[52px]">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => onOpen(notice, 'notice')}
                  aria-haspopup="dialog"
                >
                  {t('details')}
                </Button>
                {notice.canAppeal ? (
                  <Button size="md" onClick={() => onOpen(notice, 'appeal')} aria-haspopup="dialog">
                    {t('appeal')}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ReportUpdates({ updates }: { updates: readonly ReportUpdate[] }) {
  const t = useTranslations('Moderation.Standing');
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="text-body-sm font-semibold text-fg-secondary">
        {t('reports')}
      </h3>
      {updates.length === 0 ? (
        <p className="animate-fade-in rounded-xl bg-canvas px-4 py-4 text-body-sm text-fg-secondary">
          {t('reportsEmpty')}
        </p>
      ) : (
        <>
          <ul className="flex enter-stagger flex-col">
            {updates.map((update) => (
              <li
                key={update.id}
                className="flex items-start gap-3 border-line py-3 not-first:border-t"
              >
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-icon"
                >
                  <ShellIcon
                    name={update.outcome === 'actionTaken' ? 'check-circle' : 'info'}
                    size={18}
                  />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-body-md text-fg">
                    {update.outcome === 'actionTaken'
                      ? t('reportActionTaken')
                      : t('reportNoAction')}
                  </p>
                  <p className="text-body-sm text-fg-tertiary">
                    {t('reportOn', { date: longDay(update.at) })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-body-sm text-fg-tertiary">{t('reportsNote')}</p>
        </>
      )}
    </section>
  );
}
