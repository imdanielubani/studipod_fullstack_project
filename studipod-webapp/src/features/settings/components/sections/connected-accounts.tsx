'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { CALENDAR_ROUTES } from '@/features/calendar/lib/sample-calendar';
import { useCalendarStore, type SyncStatus } from '@/features/calendar/lib/calendar-store';

import { useSettingsStore } from '../../lib/settings-store';
import { ConfirmPopup, useLastValue } from '../dialogs/popup';
import {
  Hint,
  Pill,
  SettingRow,
  SettingsCard,
  TextButton,
  useSampleRequest,
  useSettingsToast,
} from '../settings-ui';

type Provider = 'apple' | 'google';
const PROVIDER_NAMES: Record<Provider, string> = { apple: 'Apple', google: 'Google' };

function Badge({ icon }: { icon: ShellIconName }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong">
      <ShellIcon name={icon} size={18} />
    </span>
  );
}

function Rows({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <ul aria-labelledby={labelledBy} className="-my-1 flex flex-col">
      {children}
    </ul>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <li className="border-line py-3 not-first:border-t">{children}</li>;
}

/**
 * Connected accounts (design "Settings — connected accounts"): the ways to log in (email is
 * the main one; Apple and Google can be added) and calendars, which are set up in Calendar.
 */
export function ConnectedAccounts() {
  const t = useTranslations('Settings.Connected');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const loginTitleId = useId();
  const calendarsTitleId = useId();
  const email = useSettingsStore((state) => state.personal.email);
  const connected = useSettingsStore((state) => state.connected);
  const googleSync = useCalendarStore((state) => state.sync);
  const update = useSettingsStore((state) => state.update);
  const { isBusy, run } = useSampleRequest();
  const [connecting, setConnecting] = useState<Provider | null>(null);
  const [toDisconnect, setToDisconnect] = useState<Provider | null>(null);
  const shownProvider = useLastValue(toDisconnect);
  const shownName = shownProvider ? PROVIDER_NAMES[shownProvider] : '';

  const connect = (provider: Provider) => {
    setConnecting(provider);
    run(() => {
      setConnecting(null);
      update('connected', { [provider]: true });
      const name = PROVIDER_NAMES[provider];
      toast(
        'settings-connected',
        t('connectedTitle', { provider: name }),
        provider === 'apple' ? t('appleConnectedBody') : t('connectedBody', { provider: name }),
      );
    });
  };

  const providerRow = (provider: Provider, icon: ShellIconName, hint: string) => {
    const name = PROVIDER_NAMES[provider];
    const isOn = connected[provider];
    return (
      <Row key={provider}>
        <SettingRow
          leading={<Badge icon={icon} />}
          title={name}
          description={isOn ? t('connectedAs', { email }) : hint}
          action={
            isOn ? (
              <TextButton
                tone="danger"
                onClick={() => setToDisconnect(provider)}
                aria-label={t('disconnectLabel', { provider: name })}
                aria-haspopup="dialog"
              >
                {t('disconnect')}
              </TextButton>
            ) : (
              <Button
                variant="secondary"
                size="md"
                onClick={() => connect(provider)}
                isLoading={connecting === provider}
                loadingLabel={t('connecting')}
                disabled={isBusy && connecting !== provider}
                aria-label={t('connectLabel', { provider: name })}
              >
                {t('connect')}
              </Button>
            )
          }
        />
      </Row>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard title={t('loginTitle')} subtitle={t('loginSubtitle')} titleId={loginTitleId}>
        <Rows labelledBy={loginTitleId}>
          <Row>
            <SettingRow
              leading={<Badge icon="mail" />}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {t('emailPassword')}
                  <Pill tone="brand">{t('main')}</Pill>
                </span>
              }
              description={email}
            />
          </Row>
          {providerRow('apple', 'user', t('appleHint'))}
          {providerRow('google', 'search', t('notConnected'))}
        </Rows>
      </SettingsCard>

      <SettingsCard
        title={t('calendarsTitle')}
        subtitle={t('calendarsSubtitle')}
        titleId={calendarsTitleId}
      >
        <Rows labelledBy={calendarsTitleId}>
          <CalendarRow name={t('googleCalendar')} status={googleSync} />
          <CalendarRow name={t('outlook')} status="off" />
        </Rows>
        <Hint className="border-t border-line pt-3">{t('footer')}</Hint>
      </SettingsCard>

      <ConfirmPopup
        open={toDisconnect !== null}
        title={t('Disconnect.title', { provider: shownName })}
        description={t('Disconnect.body', { provider: shownName })}
        cancelLabel={tc('cancel')}
        confirmLabel={t('Disconnect.submit')}
        tone="danger"
        onCancel={() => setToDisconnect(null)}
        onConfirm={() => {
          const provider = toDisconnect;
          setToDisconnect(null);
          if (!provider) return;
          update('connected', { [provider]: false });
          toast(
            'settings-connected',
            t('Disconnect.doneTitle', { provider: PROVIDER_NAMES[provider] }),
            t('Disconnect.doneBody'),
          );
        }}
      />
    </div>
  );
}

/**
 * A calendar under Calendars. Calendars are set up in Calendar, so the row shows the
 * connection made there: Connect, Manage once it syncs, or Reconnect when sync stopped.
 */
function CalendarRow({ name, status }: { name: string; status: SyncStatus }) {
  const t = useTranslations('Settings.Connected');
  const link = {
    off: {
      href: SHELL_ROUTES.calendar,
      text: t('connect'),
      label: t('connectLabel', { provider: name }),
    },
    connected: {
      href: CALENDAR_ROUTES.sync,
      text: t('manage'),
      label: t('manageLabel', { provider: name }),
    },
    stopped: {
      href: CALENDAR_ROUTES.sync,
      text: t('reconnect'),
      label: t('reconnectLabel', { provider: name }),
    },
  }[status];
  const description = {
    off: t('notConnected'),
    connected: t('calendarConnected'),
    stopped: <span className="text-danger-fg">{t('calendarStopped')}</span>,
  }[status];
  return (
    <Row>
      <SettingRow
        leading={<Badge icon="calendar" />}
        title={name}
        description={description}
        action={
          <Link
            href={link.href}
            aria-label={link.label}
            className="shrink-0 rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {link.text}
          </Link>
        }
      />
    </Row>
  );
}
