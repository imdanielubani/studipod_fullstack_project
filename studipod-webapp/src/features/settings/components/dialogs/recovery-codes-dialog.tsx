'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PasswordField } from '@/components/ui/text-field';
import { isApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import { ACCOUNT_ERROR_CODES as CODES, type RecoveryCodes } from '../../api/account';
import { useRegenerateRecoveryCodes } from '../../hooks/use-account';
import { Note, TextButton } from '../settings-ui';
import { Popup, PopupForm } from './popup';
import { RecoveryCodesPanel } from './recovery-codes-panel';
import { SecondFactorField, wrongCodeMessage } from './turn-off-two-step-dialog';

const SIX_DIGITS = /^\d{6}$/;

type RecoveryCodesDialogProps = {
  open: boolean;
  /** With a password, it can confirm instead of a code from the app. */
  hasPassword: boolean;
  onCancel: () => void;
  onDone: () => void;
};

/**
 * Make new recovery codes: confirm with a code from the authenticator app (or the password),
 * then the new codes are shown once, like when two-step was turned on. The old ones stop
 * working.
 */
export function RecoveryCodesDialog({
  open,
  hasPassword,
  onCancel,
  onDone,
}: RecoveryCodesDialogProps) {
  const t = useTranslations('Settings.Security.RecoveryCodes');
  const ts = useTranslations('Settings.Security');
  const tc = useTranslations('Settings.Common');
  const email = useSessionStore((state) => state.session?.candidate.email ?? '');
  const regenerate = useRegenerateRecoveryCodes();
  const [usePassword, setUsePassword] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<{ field?: string; form?: string }>({});
  const [codes, setCodes] = useState<RecoveryCodes | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setUsePassword(false);
      setValue('');
      setError({});
      setCodes(null);
      regenerate.reset();
    }
  }
  const isBusy = regenerate.isPending;

  const submit = () => {
    if (usePassword ? !value : !SIX_DIGITS.test(value)) {
      setError({ field: usePassword ? tc('passwordRequired') : ts('TurnOff.codeRequired') });
      return;
    }
    setError({});
    regenerate.mutate(usePassword ? { password: value } : { code: value }, {
      onSuccess: setCodes,
      onError: (failure) => {
        const code = isApiError(failure) ? failure.code : null;
        setValue('');
        if (code === CODES.passwordIncorrect) {
          setError({ field: ts('ChangePassword.currentWrong') });
        } else if (code === CODES.twoStepCodeIncorrect) {
          setError({
            field: wrongCodeMessage(failure, (key, values) => ts(`TwoStep.${key}`, values)),
          });
        } else if (code === CODES.accountLocked) {
          setError({ form: ts('TwoStep.locked') });
        } else {
          setError({ form: t('failed') });
        }
      },
    });
  };

  if (codes) {
    return (
      <Popup open={open} title={t('title')} isAlert>
        <RecoveryCodesPanel
          codes={codes.recoveryCodes}
          generatedAt={codes.generatedAt}
          email={email}
          onDone={onDone}
        />
      </Popup>
    );
  }

  return (
    <Popup
      open={open}
      title={t('newTitle')}
      description={usePassword ? t('newBodyPassword') : t('newBody')}
      onDismiss={isBusy ? undefined : onCancel}
    >
      <PopupForm
        onSubmit={submit}
        onCancel={onCancel}
        cancelLabel={tc('cancel')}
        submitLabel={t('submit')}
        submittingLabel={t('submitting')}
        isSubmitting={isBusy}
      >
        {error.form ? (
          <Note tone="warning" icon="alert">
            <span role="alert">{error.form}</span>
          </Note>
        ) : null}
        {usePassword ? (
          <PasswordField
            appearance="outline"
            label={tc('passwordLabel')}
            placeholder={tc('passwordPlaceholder')}
            autoComplete="current-password"
            showLabel={tc('show')}
            hideLabel={tc('hide')}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              if (error.field) setError({});
            }}
            error={error.field ?? null}
            disabled={isBusy}
            className="animate-enter"
          />
        ) : (
          <SecondFactorField
            isRecovery={false}
            value={value}
            onChange={(next) => {
              setValue(next);
              if (error.field) setError({});
            }}
            error={error.field ?? null}
            disabled={isBusy}
            codeLabel={ts('TurnOff.code')}
          />
        )}
        {hasPassword ? (
          <TextButton
            onClick={() => {
              setUsePassword((current) => !current);
              setValue('');
              setError({});
            }}
            disabled={isBusy}
            className="self-start"
          >
            {usePassword ? t('useCode') : t('usePassword')}
          </TextButton>
        ) : null}
      </PopupForm>
    </Popup>
  );
}
