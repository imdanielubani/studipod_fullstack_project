'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import { formatDay, isoDay, parseDay, type Device } from '../../lib/sample-settings';
import { useSettingsStore } from '../../lib/settings-store';
import { ChangePasswordDialog } from '../dialogs/change-password-dialog';
import { ConfirmPopup, useLastValue } from '../dialogs/popup';
import { TurnOffTwoStepDialog } from '../dialogs/turn-off-two-step-dialog';
import { TwoStepDialog } from '../dialogs/two-step-dialog';
import { Hint, Pill, SettingRow, SettingsCard, TextButton, useSettingsToast } from '../settings-ui';

type Open = 'password' | 'two-step' | 'two-step-off' | 'others' | null;

/**
 * Password & security (design "Settings — password & security"): the password, two-step
 * verification, and every device that is logged in, each with Log out.
 */
export function SecuritySettings() {
  const t = useTranslations('Settings.Security');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const security = useSettingsStore((state) => state.security);
  const update = useSettingsStore((state) => state.update);
  const devicesTitleId = useId();
  const [open, setOpen] = useState<Open>(null);
  const [deviceToLogOut, setDeviceToLogOut] = useState<Device | null>(null);
  const shownDevice = useLastValue(deviceToLogOut);
  const close = () => setOpen(null);
  const others = security.devices.filter((device) => device.lastActive !== null);

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard>
        <SettingRow
          title={t('passwordTitle')}
          description={t('passwordChanged', {
            date: formatDay(parseDay(security.passwordChangedOn), {
              withYear: true,
              withWeekday: false,
            }),
          })}
          action={
            <Button
              variant="secondary"
              size="md"
              onClick={() => setOpen('password')}
              aria-haspopup="dialog"
            >
              {t('changePassword')}
            </Button>
          }
          className="max-sm:flex-wrap"
        />
      </SettingsCard>

      <SettingsCard>
        <SettingRow
          title={
            <span className="flex flex-wrap items-center gap-2">
              {t('twoStepTitle')}
              {security.isTwoStepOn ? (
                <Pill tone="success" icon="check">
                  {t('on')}
                </Pill>
              ) : null}
            </span>
          }
          description={security.isTwoStepOn ? t('twoStepOn') : t('twoStepOff')}
          action={
            security.isTwoStepOn ? (
              <Button
                variant="secondary"
                size="md"
                onClick={() => setOpen('two-step-off')}
                aria-haspopup="dialog"
              >
                {t('turnOff')}
              </Button>
            ) : (
              <Button size="md" onClick={() => setOpen('two-step')} aria-haspopup="dialog">
                {t('turnOn')}
              </Button>
            )
          }
          className="max-sm:flex-wrap"
        />
      </SettingsCard>

      <SettingsCard
        title={t('devicesTitle')}
        titleId={devicesTitleId}
        aside={
          others.length > 0 ? (
            <TextButton tone="danger" onClick={() => setOpen('others')} aria-haspopup="dialog">
              {t('logOutOthers')}
            </TextButton>
          ) : null
        }
      >
        <ul aria-labelledby={devicesTitleId} className="-my-1 flex flex-col">
          {security.devices.map((device) => (
            <DeviceRow key={device.id} device={device} onLogOut={() => setDeviceToLogOut(device)} />
          ))}
        </ul>
        <Hint className="border-t border-line pt-3">{t('footer')}</Hint>
      </SettingsCard>

      <ChangePasswordDialog
        open={open === 'password'}
        onCancel={close}
        onChanged={() => {
          close();
          update('security', {
            passwordChangedOn: isoDay(new Date()),
            devices: security.devices.filter((device) => device.lastActive === null),
          });
          toast('settings-password', t('ChangePassword.doneTitle'), t('ChangePassword.doneBody'));
        }}
      />
      <TwoStepDialog
        open={open === 'two-step'}
        onCancel={close}
        onTurnedOn={() => {
          close();
          update('security', { isTwoStepOn: true });
          toast('settings-two-step', t('TwoStep.doneTitle'), t('TwoStep.doneBody'));
        }}
      />
      <TurnOffTwoStepDialog
        open={open === 'two-step-off'}
        onCancel={close}
        onTurnedOff={() => {
          close();
          update('security', { isTwoStepOn: false });
          toast('settings-two-step', t('TurnOff.doneTitle'), t('TurnOff.doneBody'));
        }}
      />
      <ConfirmPopup
        open={open === 'others'}
        title={t('LogOutOthers.title')}
        description={t('LogOutOthers.body')}
        cancelLabel={tc('cancel')}
        confirmLabel={t('LogOutOthers.submit')}
        tone="danger"
        onCancel={close}
        onConfirm={() => {
          close();
          update('security', {
            devices: security.devices.filter((device) => device.lastActive === null),
          });
          toast('settings-devices', t('LogOutOthers.doneTitle'), t('LogOutOthers.doneBody'));
        }}
      />
      <ConfirmPopup
        open={deviceToLogOut !== null}
        title={t('LogOutDevice.title', { device: shownDevice?.name ?? '' })}
        description={t('LogOutDevice.body')}
        cancelLabel={tc('cancel')}
        confirmLabel={t('LogOutDevice.submit')}
        tone="danger"
        onCancel={() => setDeviceToLogOut(null)}
        onConfirm={() => {
          const device = deviceToLogOut;
          setDeviceToLogOut(null);
          if (!device) return;
          update('security', {
            devices: security.devices.filter((entry) => entry.id !== device.id),
          });
          toast(
            'settings-devices',
            t('LogOutDevice.doneTitle', { device: device.shortName }),
            t('LogOutDevice.doneBody'),
          );
        }}
      />
    </div>
  );
}

function DeviceRow({ device, onLogOut }: { device: Device; onLogOut: () => void }) {
  const t = useTranslations('Settings.Security');
  const isCurrent = device.lastActive === null;
  return (
    <li className="flex animate-fade-in items-center gap-3 border-line py-3 not-first:border-t">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong">
        <ShellIcon name="video" size={18} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex flex-wrap items-center gap-2 text-body-md font-medium text-fg">
          {device.name}
          {isCurrent ? <Pill tone="brand">{t('thisDevice')}</Pill> : null}
        </p>
        <p className="text-body-sm text-fg-secondary">
          {isCurrent
            ? t('activeNow', { place: device.place })
            : t('lastActive', { place: device.place, when: device.lastActive ?? '' })}
        </p>
      </div>
      {isCurrent ? null : (
        <TextButton
          tone="danger"
          onClick={onLogOut}
          aria-label={t('logOutDeviceLabel', { device: device.name })}
          aria-haspopup="dialog"
        >
          {t('logOutDevice')}
        </TextButton>
      )}
    </li>
  );
}
