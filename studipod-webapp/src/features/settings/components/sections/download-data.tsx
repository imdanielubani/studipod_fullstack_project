'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { ACCOUNT_ERROR_CODES as CODES, type DataExport } from '../../api/account';
import { useAccount, useDataExport, useRequestDataExport } from '../../hooks/use-account';
import { formatBytes, formatWhen } from '../../lib/account-format';
import {
  EXPORT_LINK_DAYS,
  addDays,
  formatDay,
  type SettingsPreview,
} from '../../lib/sample-settings';
import { useSettingsStore } from '../../lib/settings-store';
import { Note, SettingsCard, SettingsSkeleton, useSettingsToast } from '../settings-ui';
import { LoadFailed } from './load-failed';

const ITEMS = ['account', 'partners', 'sessions', 'messages', 'other'] as const;

/** The name the file downloads under (the server sets the same). */
export const EXPORT_FILE_NAME = 'studipod-data.json';

/** `?preview=ready`: the design's ready file, whatever the account holds. */
function readyPreview(now: Date): DataExport {
  return {
    status: 'ready',
    requestedAt: now.toISOString(),
    readyAt: now.toISOString(),
    expiresAt: addDays(now, EXPORT_LINK_DAYS).toISOString(),
    sizeBytes: 4_404_019,
    nextRequestAt: addDays(now, 1).toISOString(),
    download: { url: 'about:blank', expiresAt: now.toISOString() },
  };
}

/**
 * Download your data (design "Settings — download your data"): what the file holds, then
 * Request my data (once a day). The file is built in the background and a link that lasts
 * 7 days is emailed; while it is ready it also downloads from here. `?preview=ready` shows
 * the ready file.
 */
export function DownloadData({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Data');
  const titleId = useId();
  const exportState = useDataExport();

  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      <ul className="flex flex-col gap-2">
        {ITEMS.map((item, index) => (
          <li
            key={item}
            className="flex animate-enter items-start gap-2.5 text-body-md text-fg"
            style={{ animationDelay: `${index * 40}ms` }}
          >
            <ShellIcon name="check" size={16} className="mt-0.5 shrink-0 text-icon-success" />
            {t(`items.${item}`)}
          </li>
        ))}
      </ul>
      <p className="text-body-sm text-fg-secondary">{t('format')}</p>

      {preview === 'ready' ? (
        <ExportStatus state={readyPreview(new Date())} />
      ) : exportState.isPending ? (
        <SettingsSkeleton />
      ) : exportState.isError ? (
        <LoadFailed onRetry={() => void exportState.refetch()} />
      ) : (
        <ExportStatus state={exportState.data} />
      )}
    </SettingsCard>
  );
}

function ExportStatus({ state }: { state: DataExport }) {
  const t = useTranslations('Settings.Data');
  const toast = useSettingsToast();
  const sessionEmail = useSettingsStore((store) => store.personal.email);
  const account = useAccount();
  const email = account.data?.email ?? sessionEmail;
  const request = useRequestDataExport();
  const [problem, setProblem] = useState<string | null>(null);
  const now = new Date();
  const canAskAt = state.nextRequestAt ? new Date(state.nextRequestAt) : null;
  const canAsk = !canAskAt || canAskAt <= now;

  const ask = () =>
    request.mutate(undefined, {
      onSuccess: () => {
        setProblem(null);
        toast('settings-data', t('requestedTitle'), t('requestedBody'));
      },
      onError: (error) => {
        const code = isApiError(error) ? error.code : null;
        setProblem(
          code === CODES.dataExportTooSoon
            ? t('tooSoon')
            : code === CODES.dataExportUnavailable
              ? t('unavailable')
              : t('requestFailed'),
        );
      },
    });

  const requestedWhen = (() => {
    if (!state.requestedAt) return '';
    const when = formatWhen(state.requestedAt, now);
    return when.kind === 'today'
      ? t('whenToday', { time: when.text })
      : when.kind === 'yesterday'
        ? t('whenYesterday')
        : when.text;
  })();
  const nextLine = (() => {
    if (!canAskAt || canAsk) return null;
    const time = `${String(canAskAt.getHours()).padStart(2, '0')}:${String(canAskAt.getMinutes()).padStart(2, '0')}`;
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const when =
      formatWhen(canAskAt.toISOString(), now).kind === 'today'
        ? t('whenToday', { time })
        : formatWhen(canAskAt.toISOString(), tomorrow).kind === 'today'
          ? t('whenTomorrow', { time })
          : formatDay(canAskAt);
    return t('nextRequest', { when });
  })();

  const requestButton = (
    <div className="flex flex-col items-end gap-2 max-md:mt-2 max-md:items-stretch">
      <Button
        size="md"
        onClick={ask}
        isLoading={request.isPending}
        loadingLabel={t('requesting')}
        disabled={!canAsk}
        className="max-md:h-12 max-md:w-full"
      >
        {t('request')}
      </Button>
      {nextLine ? (
        <p className="animate-fade-in text-caption text-fg-secondary">{nextLine}</p>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {state.status === 'ready' && state.download ? (
        <Note
          tone="success"
          icon="check-circle"
          title={t('readyTitle')}
          action={
            <a
              href={state.download.url}
              download={EXPORT_FILE_NAME}
              rel="noopener noreferrer"
              onClick={() =>
                toast(
                  'settings-data',
                  t('downloadTitle'),
                  t('downloadBody', { file: EXPORT_FILE_NAME }),
                )
              }
              className={cn(buttonVariants({ size: 'md' }), 'shrink-0 gap-1.5 self-center')}
            >
              <ShellIcon name="download" size={16} />
              {t('download')}
            </a>
          }
        >
          {t('readyBody', {
            file: EXPORT_FILE_NAME,
            size: formatBytes(state.sizeBytes ?? 0),
            date: formatDay(new Date(state.expiresAt ?? now), { withWeekday: false }),
          })}
        </Note>
      ) : null}

      {state.status === 'preparing' ? (
        <Note tone="info" icon="clock" title={t('preparingTitle')}>
          <span role="status">{t('preparingBody', { when: requestedWhen, email })}</span>
        </Note>
      ) : null}

      {state.status === 'failed' ? (
        <Note tone="warning" icon="alert" title={t('failedTitle')}>
          {t('failedBody')}
        </Note>
      ) : null}

      {state.status === 'expired' ? (
        <Note tone="neutral" icon="info" title={t('expiredTitle')}>
          {t('expiredBody')}
        </Note>
      ) : null}

      {problem ? (
        <Note tone="warning" icon="alert">
          <span role="alert">{problem}</span>
        </Note>
      ) : null}

      {state.status === 'preparing' ? null : state.status === 'ready' ? (
        nextLine ? (
          <p className="text-caption text-fg-secondary">{nextLine}</p>
        ) : (
          requestButton
        )
      ) : (
        requestButton
      )}
    </div>
  );
}
