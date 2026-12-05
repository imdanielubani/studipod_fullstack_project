'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import {
  EXPORT_LINK_DAYS,
  addDays,
  formatDay,
  type SettingsPreview,
} from '../../lib/sample-settings';
import { useSettingsStore } from '../../lib/settings-store';
import { Note, SettingsCard, useSampleRequest, useSettingsToast } from '../settings-ui';

const ITEMS = ['profile', 'sessions', 'messages', 'notes', 'payments'] as const;

/** "studipod-data-daniel-ubani.zip" */
export function exportFileName(name: string): string {
  const slug = name
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug ? `studipod-data-${slug}.zip` : 'studipod-data.zip';
}

/**
 * Download your data (design "Settings — download your data"): what the file holds, then
 * Request my data. It is prepared (emailed within 48 hours) and, once ready, downloads for
 * 7 days. `?preview=ready` shows the ready file.
 */
export function DownloadData({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Data');
  const toast = useSettingsToast();
  const titleId = useId();
  const personal = useSettingsStore((state) => state.personal);
  const email = personal.email;
  const file = exportFileName(`${personal.firstName} ${personal.lastName}`);
  const dataExport = useSettingsStore((state) => state.dataExport);
  const update = useSettingsStore((state) => state.update);
  const { isBusy, run } = useSampleRequest();
  const isReady = preview === 'ready';

  const request = () =>
    run(() => {
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      update('dataExport', { status: 'preparing', requestedAt: time });
      toast('settings-data', t('requestedTitle'), t('requestedBody'));
    });

  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      <ul className="flex flex-col gap-2">
        {ITEMS.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-body-md text-fg">
            <ShellIcon name="check" size={16} className="mt-0.5 text-icon-success" />
            {t(`items.${item}`)}
          </li>
        ))}
      </ul>
      <p className="text-body-sm text-fg-secondary">{t('format')}</p>

      {isReady ? (
        <Note
          tone="success"
          icon="check-circle"
          title={t('readyTitle')}
          action={
            <Button
              size="md"
              className="shrink-0 gap-1.5 self-center"
              onClick={() =>
                toast('settings-data', t('downloadTitle'), t('downloadBody', { file }))
              }
            >
              {t('download')}
            </Button>
          }
        >
          {t('readyBody', {
            file,
            date: formatDay(addDays(new Date(), EXPORT_LINK_DAYS)),
          })}
        </Note>
      ) : dataExport.status === 'preparing' ? (
        <Note tone="info" icon="clock" title={t('preparingTitle')}>
          <span role="status">
            {t('preparingBody', { time: dataExport.requestedAt ?? '', email })}
          </span>
        </Note>
      ) : (
        <div className="flex justify-end max-md:mt-2">
          <Button
            size="md"
            onClick={request}
            isLoading={isBusy}
            loadingLabel={t('requesting')}
            className="max-md:h-12 max-md:w-full"
          >
            {t('request')}
          </Button>
        </div>
      )}
    </SettingsCard>
  );
}
