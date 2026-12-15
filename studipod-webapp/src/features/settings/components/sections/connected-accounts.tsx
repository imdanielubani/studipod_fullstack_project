'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import type { SsoProvider } from '@/features/authentication/api/contract';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { isApiError } from '@/lib/api/api-error';

import {
  ACCOUNT_ERROR_CODES as CODES,
  type LinkedAccount,
  type SignInMethods,
} from '../../api/account';
import {
  useConnectProvider,
  useDisconnectProvider,
  useSignInMethods,
} from '../../hooks/use-account';
import { formatDay } from '../../lib/sample-settings';
import { AsyncConfirmPopup } from '../dialogs/async-confirm-popup';
import { useLastValue } from '../dialogs/popup';
import {
  Hint,
  Note,
  Pill,
  SettingRow,
  SettingsCard,
  SettingsSkeleton,
  TextButton,
  useSettingsToast,
} from '../settings-ui';
import { LoadFailed } from './load-failed';

const PROVIDER_NAMES: Record<SsoProvider, string> = { apple: 'Apple', google: 'Google' };
const PROVIDER_ICONS: Record<SsoProvider, ShellIconName> = { apple: 'user', google: 'search' };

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

function Row({ index = 0, children }: { index?: number; children: ReactNode }) {
  return (
    <li
      className="animate-enter border-line py-3 not-first:border-t"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      {children}
    </li>
  );
}

/** True while the account can still log in once this connection is removed. */
export function canDisconnect(methods: SignInMethods, identityId: string): boolean {
  return methods.hasPassword || methods.linked.some((entry) => entry.id !== identityId);
}

/**
 * Connected accounts (design "Settings — connected accounts"): the ways to log in (email and
 * password, Google, Apple), read from the account. Connecting opens the same Google or Apple
 * pop-up as log in; disconnecting is offered only while another way to log in remains.
 * Calendar sync isn't built yet, so calendars say Coming soon.
 */
export function ConnectedAccounts() {
  const t = useTranslations('Settings.Connected');
  const calendarsTitleId = useId();
  const methods = useSignInMethods();

  return (
    <div className="flex flex-col gap-4">
      {methods.isPending ? (
        <SettingsSkeleton />
      ) : methods.isError ? (
        <LoadFailed onRetry={() => void methods.refetch()} />
      ) : (
        <LogInMethods methods={methods.data} />
      )}

      <SettingsCard
        title={t('calendarsTitle')}
        subtitle={t('calendarsSubtitle')}
        titleId={calendarsTitleId}
      >
        <Rows labelledBy={calendarsTitleId}>
          {[t('googleCalendar'), t('outlook')].map((name, index) => (
            <Row key={name} index={index}>
              <SettingRow
                leading={<Badge icon="calendar" />}
                title={name}
                description={t('calendarSoon')}
                action={<Pill tone="neutral">{t('comingSoon')}</Pill>}
              />
            </Row>
          ))}
        </Rows>
        <Hint className="border-t border-line pt-3">{t('footer')}</Hint>
      </SettingsCard>
    </div>
  );
}

function LogInMethods({ methods }: { methods: SignInMethods }) {
  const t = useTranslations('Settings.Connected');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const loginTitleId = useId();
  const connect = useConnectProvider();
  const disconnect = useDisconnectProvider();
  const [connecting, setConnecting] = useState<SsoProvider | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [toDisconnect, setToDisconnect] = useState<LinkedAccount | null>(null);
  const [disconnectProblem, setDisconnectProblem] = useState<string | null>(null);
  const shown = useLastValue(toDisconnect);
  const shownName = shown ? PROVIDER_NAMES[shown.provider] : '';
  const abort = useRef<AbortController | null>(null);
  // Leaving the page drops a pop-up that is still open.
  useEffect(() => () => abort.current?.abort(), []);

  const startConnect = (provider: SsoProvider) => {
    const name = PROVIDER_NAMES[provider];
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setProblem(null);
    setConnecting(provider);
    connect.mutate(
      { provider, signal: controller.signal },
      {
        onSuccess: () => {
          toast(
            'settings-connected',
            t('connectedTitle', { provider: name }),
            provider === 'apple' ? t('appleConnectedBody') : t('connectedBody', { provider: name }),
          );
        },
        onError: (error) => {
          const code = isApiError(error) ? error.code : null;
          // Closing the pop-up or leaving the page isn't a problem.
          if (code === CODES.ssoCancelled) return;
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setProblem(
            code === CODES.identityInUse
              ? t('identityInUse', { provider: name })
              : code === CODES.providerAlreadyLinked
                ? t('providerAlreadyLinked', { provider: name })
                : t('connectFailed', { provider: name }),
          );
        },
        onSettled: () => setConnecting(null),
      },
    );
  };

  const providerRow = (provider: SsoProvider, index: number) => {
    const name = PROVIDER_NAMES[provider];
    const entry = methods.linked.find((linked) => linked.provider === provider);
    const hint = provider === 'apple' ? t('appleHint') : t('notConnected');
    return (
      <Row key={provider} index={index}>
        <SettingRow
          leading={<Badge icon={PROVIDER_ICONS[provider]} />}
          title={name}
          description={
            entry
              ? t('connectedSince', {
                  email: entry.email,
                  date: formatDay(new Date(entry.linkedAt), { withYear: true, withWeekday: false }),
                })
              : hint
          }
          action={
            entry ? (
              canDisconnect(methods, entry.id) ? (
                <TextButton
                  tone="danger"
                  onClick={() => {
                    setDisconnectProblem(null);
                    setToDisconnect(entry);
                  }}
                  aria-label={t('disconnectLabel', { provider: name })}
                  aria-haspopup="dialog"
                >
                  {t('disconnect')}
                </TextButton>
              ) : (
                <Pill tone="neutral">{t('onlyWay')}</Pill>
              )
            ) : (
              <Button
                variant="secondary"
                size="md"
                onClick={() => startConnect(provider)}
                isLoading={connecting === provider}
                loadingLabel={t('connecting')}
                disabled={connecting !== null && connecting !== provider}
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

  const otherWay = (identity: LinkedAccount): string => {
    const other = methods.linked.find((entry) => entry.id !== identity.id);
    if (methods.hasPassword)
      return t('Disconnect.body', { provider: PROVIDER_NAMES[identity.provider] });
    return t('Disconnect.bodyOther', {
      provider: PROVIDER_NAMES[identity.provider],
      other: other ? PROVIDER_NAMES[other.provider] : '',
    });
  };

  return (
    <SettingsCard title={t('loginTitle')} subtitle={t('loginSubtitle')} titleId={loginTitleId}>
      <Rows labelledBy={loginTitleId}>
        <Row>
          <SettingRow
            leading={<Badge icon="mail" />}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {t('emailPassword')}
                {methods.hasPassword ? <Pill tone="brand">{t('main')}</Pill> : null}
              </span>
            }
            description={methods.hasPassword ? methods.email : t('passwordNotSet')}
          />
        </Row>
        {providerRow('apple', 1)}
        {providerRow('google', 2)}
      </Rows>
      {problem ? (
        <Note tone="warning" icon="alert">
          <span role="alert">{problem}</span>
        </Note>
      ) : null}

      <AsyncConfirmPopup
        open={toDisconnect !== null}
        title={t('Disconnect.title', { provider: shownName })}
        description={shown ? otherWay(shown) : ''}
        cancelLabel={tc('cancel')}
        confirmLabel={t('Disconnect.submit')}
        confirmingLabel={t('disconnecting')}
        tone="danger"
        isBusy={disconnect.isPending}
        problem={disconnectProblem}
        onCancel={() => setToDisconnect(null)}
        onConfirm={() => {
          const identity = toDisconnect;
          if (!identity) return;
          disconnect.mutate(identity.id, {
            onSuccess: () => {
              setToDisconnect(null);
              toast(
                'settings-connected',
                t('Disconnect.doneTitle', { provider: PROVIDER_NAMES[identity.provider] }),
                t('Disconnect.doneBody'),
              );
            },
            onError: (error) =>
              setDisconnectProblem(
                isApiError(error) && error.code === CODES.lastSignInMethod
                  ? t('onlyWayBody')
                  : t('disconnectFailed'),
              ),
          });
        }}
      />
    </SettingsCard>
  );
}
