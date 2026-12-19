'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import type { Account, DeviceSession, TwoStepStatus } from '../../api/account';
import {
  useAccount,
  useDevices,
  useLogOutDevice,
  useLogOutOtherDevices,
  useSendSetPasswordLink,
  useTwoStep,
} from '../../hooks/use-account';
import { formatWhen, placeOf } from '../../lib/account-format';
import { formatDay } from '../../lib/sample-settings';
import { AsyncConfirmPopup } from '../dialogs/async-confirm-popup';
import { ChangePasswordDialog } from '../dialogs/change-password-dialog';
import { useLastValue } from '../dialogs/popup';
import { RecoveryCodesDialog } from '../dialogs/recovery-codes-dialog';
import { TurnOffTwoStepDialog } from '../dialogs/turn-off-two-step-dialog';
import { TwoStepDialog } from '../dialogs/two-step-dialog';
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

type Open = 'password' | 'two-step' | 'two-step-off' | 'recovery-codes' | 'others' | null;

/** Fewer recovery codes than this and the card suggests making new ones. */
const LOW_RECOVERY_CODES = 3;

/**
 * Password & security (design "Settings — password & security"): the password (or, for
 * accounts that log in with Google or Apple, a link to set one), two-step verification, and
 * every device that is logged in, each with Log out. Devices come from the account's sessions.
 */
export function SecuritySettings() {
  const t = useTranslations('Settings.Security');
  const toast = useSettingsToast();
  const account = useAccount();
  const twoStep = useTwoStep();
  const hasPassword = account.data?.hasPassword ?? true;
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  return (
    <div className="flex flex-col gap-4">
      {account.isPending ? (
        <SettingsSkeleton />
      ) : account.isError ? (
        <LoadFailed onRetry={() => void account.refetch()} />
      ) : (
        <PasswordCard account={account.data} onChange={() => setOpen('password')} />
      )}

      {twoStep.isPending ? (
        <SettingsSkeleton />
      ) : twoStep.isError ? (
        <LoadFailed onRetry={() => void twoStep.refetch()} />
      ) : (
        <TwoStepCard
          status={twoStep.data}
          onTurnOn={() => setOpen('two-step')}
          onTurnOff={() => setOpen('two-step-off')}
          onNewCodes={() => setOpen('recovery-codes')}
        />
      )}

      <DevicesCard
        isLogOutOthersOpen={open === 'others'}
        onLogOutOthers={() => setOpen('others')}
        onClose={close}
      />

      <ChangePasswordDialog
        open={open === 'password'}
        onCancel={close}
        onChanged={() => {
          close();
          toast('settings-password', t('ChangePassword.doneTitle'), t('ChangePassword.doneBody'));
        }}
      />
      <TwoStepDialog
        open={open === 'two-step'}
        onCancel={close}
        onTurnedOn={() => {
          close();
          toast('settings-two-step', t('TwoStep.doneTitle'), t('TwoStep.doneBody'));
        }}
      />
      <TurnOffTwoStepDialog
        open={open === 'two-step-off'}
        hasPassword={hasPassword}
        onCancel={close}
        onTurnedOff={() => {
          close();
          toast('settings-two-step', t('TurnOff.doneTitle'), t('TurnOff.doneBody'));
        }}
      />
      <RecoveryCodesDialog
        open={open === 'recovery-codes'}
        hasPassword={hasPassword}
        onCancel={close}
        onDone={() => {
          close();
          toast(
            'settings-recovery-codes',
            t('RecoveryCodes.doneTitle'),
            t('RecoveryCodes.doneBody'),
          );
        }}
      />
    </div>
  );
}

/** Two-step verification, as the API has it: on since when, and recovery codes left. */
function TwoStepCard({
  status,
  onTurnOn,
  onTurnOff,
  onNewCodes,
}: {
  status: TwoStepStatus;
  onTurnOn: () => void;
  onTurnOff: () => void;
  onNewCodes: () => void;
}) {
  const t = useTranslations('Settings.Security');
  const isLow = status.enabled && status.recoveryCodesLeft < LOW_RECOVERY_CODES;
  return (
    <SettingsCard>
      <SettingRow
        title={
          <span className="flex flex-wrap items-center gap-2">
            {t('twoStepTitle')}
            {status.enabled ? (
              <Pill tone="success" icon="check">
                {t('on')}
              </Pill>
            ) : null}
          </span>
        }
        description={
          !status.enabled
            ? t('twoStepOff')
            : status.enabledAt
              ? t('twoStepOn', {
                  date: formatDay(new Date(status.enabledAt), {
                    withYear: true,
                    withWeekday: false,
                  }),
                })
              : t('twoStepOnNoDate')
        }
        action={
          status.enabled ? (
            <Button variant="secondary" size="md" onClick={onTurnOff} aria-haspopup="dialog">
              {t('turnOff')}
            </Button>
          ) : (
            <Button size="md" onClick={onTurnOn} aria-haspopup="dialog">
              {t('turnOn')}
            </Button>
          )
        }
        className="max-sm:flex-wrap"
      />
      {status.enabled ? (
        <div className="mt-4 flex animate-enter flex-col gap-3 border-t border-line pt-4">
          <SettingRow
            title={t('codesLeft', { count: status.recoveryCodesLeft })}
            action={
              <TextButton onClick={onNewCodes} aria-haspopup="dialog">
                {t('newCodes')}
              </TextButton>
            }
            className="max-sm:flex-wrap"
          />
          {isLow && status.recoveryCodesLeft > 0 ? (
            <Note tone="warning" icon="alert">
              {t('codesLow')}
            </Note>
          ) : null}
        </div>
      ) : null}
    </SettingsCard>
  );
}

function PasswordCard({ account, onChange }: { account: Account; onChange: () => void }) {
  const t = useTranslations('Settings.Security');
  const setLink = useSendSetPasswordLink();
  const [isSent, setIsSent] = useState(false);

  if (!account.hasPassword) {
    return (
      <SettingsCard>
        <SettingRow
          title={t('passwordTitle')}
          description={t('noPasswordBody')}
          action={
            <Button
              variant="secondary"
              size="md"
              isLoading={setLink.isPending}
              loadingLabel={t('setPasswordSending')}
              disabled={isSent}
              onClick={() => setLink.mutate(account.email, { onSuccess: () => setIsSent(true) })}
            >
              {t('setPassword')}
            </Button>
          }
          className="max-sm:flex-wrap"
        />
        {isSent ? (
          <Note tone="success" icon="check-circle" title={t('setPasswordSentTitle')}>
            <span role="status">{t('setPasswordSentBody', { email: account.email })}</span>
          </Note>
        ) : setLink.isError ? (
          <Note tone="warning" icon="alert">
            <span role="alert">{t('setPasswordFailed')}</span>
          </Note>
        ) : null}
      </SettingsCard>
    );
  }

  return (
    <SettingsCard>
      <SettingRow
        title={t('passwordTitle')}
        description={
          account.passwordChangedAt
            ? t('passwordChanged', {
                date: formatDay(new Date(account.passwordChangedAt), {
                  withYear: true,
                  withWeekday: false,
                }),
              })
            : t('passwordNeverChanged')
        }
        action={
          <Button variant="secondary" size="md" onClick={onChange} aria-haspopup="dialog">
            {t('changePassword')}
          </Button>
        }
        className="max-sm:flex-wrap"
      />
    </SettingsCard>
  );
}

function DevicesCard({
  isLogOutOthersOpen,
  onLogOutOthers,
  onClose,
}: {
  isLogOutOthersOpen: boolean;
  onLogOutOthers: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('Settings.Security');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const devicesTitleId = useId();
  const devices = useDevices();
  const logOutOne = useLogOutDevice();
  const logOutOthers = useLogOutOtherDevices();
  const [deviceToLogOut, setDeviceToLogOut] = useState<DeviceSession | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const shownDevice = useLastValue(deviceToLogOut);
  const others = (devices.data ?? []).filter((device) => !device.isCurrent);

  return (
    <>
      <SettingsCard
        title={t('devicesTitle')}
        titleId={devicesTitleId}
        aside={
          others.length > 0 ? (
            <TextButton tone="danger" onClick={onLogOutOthers} aria-haspopup="dialog">
              {t('logOutOthers')}
            </TextButton>
          ) : null
        }
      >
        {devices.isPending ? (
          <span
            aria-hidden
            className="block h-[132px] w-full rounded-xl bg-subtle motion-safe:animate-pulse"
          />
        ) : devices.isError ? (
          <LoadFailed onRetry={() => void devices.refetch()} />
        ) : (
          <ul aria-labelledby={devicesTitleId} className="-my-1 flex flex-col">
            {devices.data.map((device, index) => (
              <DeviceRow
                key={device.id}
                device={device}
                index={index}
                onLogOut={() => {
                  setProblem(null);
                  setDeviceToLogOut(device);
                }}
              />
            ))}
          </ul>
        )}
        <Hint className="border-t border-line pt-3">{t('footer')}</Hint>
      </SettingsCard>

      <AsyncConfirmPopup
        open={isLogOutOthersOpen}
        title={t('LogOutOthers.title')}
        description={t('LogOutOthers.body')}
        cancelLabel={tc('cancel')}
        confirmLabel={t('LogOutOthers.submit')}
        confirmingLabel={t('loggingOut')}
        tone="danger"
        isBusy={logOutOthers.isPending}
        problem={problem}
        onCancel={() => {
          setProblem(null);
          onClose();
        }}
        onConfirm={() =>
          logOutOthers.mutate(undefined, {
            onSuccess: () => {
              onClose();
              toast('settings-devices', t('LogOutOthers.doneTitle'), t('LogOutOthers.doneBody'));
            },
            onError: () => setProblem(t('logOutFailed')),
          })
        }
      />
      <AsyncConfirmPopup
        open={deviceToLogOut !== null}
        title={t('LogOutDevice.title', { device: shownDevice?.device ?? '' })}
        description={t('LogOutDevice.body')}
        cancelLabel={tc('cancel')}
        confirmLabel={t('LogOutDevice.submit')}
        confirmingLabel={t('loggingOut')}
        tone="danger"
        isBusy={logOutOne.isPending}
        problem={problem}
        onCancel={() => setDeviceToLogOut(null)}
        onConfirm={() => {
          const device = deviceToLogOut;
          if (!device) return;
          logOutOne.mutate(device.id, {
            onSuccess: () => {
              setDeviceToLogOut(null);
              toast(
                'settings-devices',
                t('LogOutDevice.doneTitle', { device: device.device }),
                t('LogOutDevice.doneBody'),
              );
            },
            onError: () => setProblem(t('logOutFailed')),
          });
        }}
      />
    </>
  );
}

/** "London · active now", "London · last active today 08:12", "Last active Mon 23 Nov". */
function useDeviceStatus(device: DeviceSession): string {
  const t = useTranslations('Settings.Security');
  const place = placeOf(device.location);
  if (device.isCurrent || device.isActiveNow) {
    return place ? t('activeNow', { place }) : t('activeNowNoPlace');
  }
  const when = formatWhen(device.lastActiveAt);
  const phrase =
    when.kind === 'today'
      ? t('whenToday', { time: when.text })
      : when.kind === 'yesterday'
        ? t('whenYesterday')
        : when.text;
  return place
    ? t('lastActive', { place, when: phrase })
    : t('lastActiveNoPlace', { when: phrase });
}

function DeviceRow({
  device,
  index,
  onLogOut,
}: {
  device: DeviceSession;
  index: number;
  onLogOut: () => void;
}) {
  const t = useTranslations('Settings.Security');
  const status = useDeviceStatus(device);
  return (
    <li
      className="flex animate-enter items-center gap-3 border-line py-3 not-first:border-t"
      style={{ animationDelay: `${Math.min(index, 5) * 40}ms` }}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong">
        <ShellIcon name={device.kind === 'DESKTOP' ? 'video' : 'message'} size={18} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex flex-wrap items-center gap-2 text-body-md font-medium text-fg">
          {device.device}
          {device.isCurrent ? <Pill tone="brand">{t('thisDevice')}</Pill> : null}
        </p>
        <p className="text-body-sm text-fg-secondary">{status}</p>
      </div>
      {device.isCurrent ? null : (
        <TextButton
          tone="danger"
          onClick={onLogOut}
          aria-label={t('logOutDeviceLabel', { device: device.device })}
          aria-haspopup="dialog"
        >
          {t('logOutDevice')}
        </TextButton>
      )}
    </li>
  );
}
