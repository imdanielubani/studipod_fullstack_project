'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PasswordField } from '@/components/ui/text-field';

import { useSampleRequest } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type TurnOffTwoStepDialogProps = { open: boolean; onCancel: () => void; onTurnedOff: () => void };

/**
 * Turn off two-step verification? (design "turn off two-step (popup)"): asks for the
 * password. Keep it on is focused first, since keeping it on is the safer choice.
 */
export function TurnOffTwoStepDialog({ open, onCancel, onTurnedOff }: TurnOffTwoStepDialogProps) {
  const t = useTranslations('Settings.Security.TurnOff');
  const tc = useTranslations('Settings.Common');
  const { isBusy, run } = useSampleRequest();
  const [password, setPassword] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setPassword('');
      setHasTried(false);
    }
  }

  return (
    <Popup
      open={open}
      title={t('title')}
      description={t('body')}
      onDismiss={isBusy ? undefined : onCancel}
      isAlert
    >
      <PopupForm
        onSubmit={() => {
          setHasTried(true);
          if (password) run(onTurnedOff);
        }}
        onCancel={onCancel}
        cancelLabel={t('keep')}
        submitLabel={t('submit')}
        submittingLabel={t('submitting')}
        isSubmitting={isBusy}
        tone="danger"
        isCancelFirst
      >
        <PasswordField
          appearance="outline"
          label={tc('passwordLabel')}
          placeholder={tc('passwordPlaceholder')}
          autoComplete="current-password"
          showLabel={tc('show')}
          hideLabel={tc('hide')}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={hasTried && !password ? tc('passwordRequired') : null}
          disabled={isBusy}
        />
      </PopupForm>
    </Popup>
  );
}
