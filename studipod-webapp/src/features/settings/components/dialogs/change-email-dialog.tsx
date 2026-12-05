'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { PasswordField, TextField } from '@/components/ui/text-field';

import { useSampleRequest } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type ChangeEmailDialogProps = {
  open: boolean;
  currentEmail: string;
  onCancel: () => void;
  onSent: (email: string) => void;
};

const EMAIL = z.email();

/**
 * Change your email (design "change email (popup)"): the new address and the password. A
 * link goes to the new address; the current one keeps working until it is confirmed.
 */
export function ChangeEmailDialog({
  open,
  currentEmail,
  onCancel,
  onSent,
}: ChangeEmailDialogProps) {
  const t = useTranslations('Settings.Personal.ChangeEmail');
  const tc = useTranslations('Settings.Common');
  const { isBusy, run } = useSampleRequest();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [hasTried, setHasTried] = useState(false);
  // Each opening starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setEmail('');
      setPassword('');
      setHasTried(false);
    }
  }

  const trimmed = email.trim();
  const emailError = !EMAIL.safeParse(trimmed).success
    ? t('invalid')
    : trimmed.toLowerCase() === currentEmail.toLowerCase()
      ? t('same')
      : null;
  const passwordError = password ? null : tc('passwordRequired');

  return (
    <Popup
      open={open}
      title={t('title')}
      description={t('body')}
      onDismiss={isBusy ? undefined : onCancel}
    >
      <PopupForm
        onSubmit={() => {
          setHasTried(true);
          if (emailError || passwordError) return;
          run(() => onSent(trimmed));
        }}
        onCancel={onCancel}
        cancelLabel={tc('cancel')}
        submitLabel={t('send')}
        submittingLabel={t('sending')}
        isSubmitting={isBusy}
      >
        <TextField
          appearance="outline"
          label={t('newEmail')}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t('newEmailPlaceholder')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={hasTried ? emailError : null}
          disabled={isBusy}
          data-autofocus
        />
        <PasswordField
          appearance="outline"
          label={tc('passwordLabel')}
          placeholder={tc('passwordPlaceholder')}
          autoComplete="current-password"
          showLabel={tc('show')}
          hideLabel={tc('hide')}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={hasTried ? passwordError : null}
          disabled={isBusy}
        />
      </PopupForm>
    </Popup>
  );
}
