'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PasswordField, TextField } from '@/components/ui/text-field';

import { DELETE_WORD, DELETION_GRACE_DAYS, UPCOMING_SESSIONS } from '../../lib/sample-settings';
import { Note, useSampleRequest } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type DeleteAccountDialogProps = { open: boolean; onCancel: () => void; onDeleted: () => void };

/**
 * Delete your account? (design "delete account (popup)"): type DELETE and the password.
 * Delete stays off until both are filled in; Keep my account is focused first.
 */
export function DeleteAccountDialog({ open, onCancel, onDeleted }: DeleteAccountDialogProps) {
  const t = useTranslations('Settings.Delete.Dialog');
  const tc = useTranslations('Settings.Common');
  const { isBusy, run } = useSampleRequest();
  const [word, setWord] = useState('');
  const [password, setPassword] = useState('');
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setWord('');
      setPassword('');
    }
  }

  const isReady = word.trim() === DELETE_WORD && password.length > 0;

  return (
    <Popup
      open={open}
      title={t('title')}
      description={t('body', { days: DELETION_GRACE_DAYS })}
      onDismiss={isBusy ? undefined : onCancel}
      isAlert
    >
      <PopupForm
        onSubmit={() => {
          if (isReady) run(onDeleted);
        }}
        onCancel={onCancel}
        cancelLabel={t('keep')}
        submitLabel={t('submit')}
        submittingLabel={t('submitting')}
        isSubmitting={isBusy}
        isSubmitDisabled={!isReady}
        tone="danger"
        isCancelFirst
      >
        <TextField
          appearance="outline"
          label={t('confirmLabel')}
          placeholder={t('confirmWord')}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={word}
          onChange={(event) => setWord(event.target.value)}
          disabled={isBusy}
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
          disabled={isBusy}
        />
        <Note tone="warning" icon="alert">
          {t('warning', { count: UPCOMING_SESSIONS })}
        </Note>
      </PopupForm>
    </Popup>
  );
}
