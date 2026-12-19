'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PasswordField, TextField } from '@/components/ui/text-field';
import { isApiError } from '@/lib/api/api-error';

import { ACCOUNT_ERROR_CODES as CODES } from '../../api/account';
import { useTurnOffTwoStep } from '../../hooks/use-account';
import { Note, TextButton } from '../settings-ui';
import { Popup, PopupForm } from './popup';

const CODE_LENGTH = 6;
const SIX_DIGITS = /^\d{6}$/;

type TurnOffTwoStepDialogProps = {
  open: boolean;
  /** Accounts that log in only with Google or Apple have no password to ask for. */
  hasPassword: boolean;
  onCancel: () => void;
  onTurnedOff: () => void;
};

type FieldErrors = { password?: string; factor?: string; form?: string };

/** The second-factor field: a 6-digit code or a recovery code, switched by a text button. */
export function SecondFactorField({
  isRecovery,
  value,
  onChange,
  onSwitch,
  error,
  disabled,
  codeLabel,
}: {
  isRecovery: boolean;
  value: string;
  onChange: (value: string) => void;
  /** Left out where only a code from the app is asked for. */
  onSwitch?: () => void;
  error: string | null;
  disabled: boolean;
  codeLabel: string;
}) {
  const t = useTranslations('Settings.Security.TurnOff');
  return (
    <div className="flex flex-col gap-2">
      {isRecovery ? (
        <TextField
          key="recovery"
          appearance="outline"
          label={t('recoveryCode')}
          placeholder={t('recoveryPlaceholder')}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          error={error}
          disabled={disabled}
          className="animate-enter [&_input]:font-mono"
        />
      ) : (
        <TextField
          key="code"
          appearance="outline"
          label={codeLabel}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH}
          value={value}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))
          }
          error={error}
          disabled={disabled}
          className="animate-enter [&_input]:font-mono [&_input]:tracking-[0.3em]"
        />
      )}
      {onSwitch ? (
        <TextButton onClick={onSwitch} disabled={disabled} className="self-start">
          {isRecovery ? t('useCode') : t('useRecovery')}
        </TextButton>
      ) : null}
    </div>
  );
}

/** A wrong code says how many tries are left before code checks pause. */
export function wrongCodeMessage(
  error: unknown,
  t: (key: 'codeWrong' | 'codeWrongCount', values?: { count: number }) => string,
): string {
  const left = isApiError(error) ? error.meta['attemptsRemaining'] : undefined;
  return typeof left === 'number' ? t('codeWrongCount', { count: left }) : t('codeWrong');
}

/**
 * Turn off two-step verification? Asks for the password (when the account has one) and a code
 * from the authenticator app, or a recovery code when the phone is lost. "Keep it on" is
 * focused first, since keeping it on is the safer choice.
 */
export function TurnOffTwoStepDialog({
  open,
  hasPassword,
  onCancel,
  onTurnedOff,
}: TurnOffTwoStepDialogProps) {
  const t = useTranslations('Settings.Security.TurnOff');
  const ts = useTranslations('Settings.Security');
  const tc = useTranslations('Settings.Common');
  const turnOff = useTurnOffTwoStep();
  const [password, setPassword] = useState('');
  const [factor, setFactor] = useState('');
  const [isRecovery, setIsRecovery] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setPassword('');
      setFactor('');
      setIsRecovery(false);
      setErrors({});
      turnOff.reset();
    }
  }
  const isBusy = turnOff.isPending;

  const errorsFor = (error: unknown): FieldErrors => {
    const code = isApiError(error) ? error.code : null;
    if (code === CODES.passwordIncorrect) return { password: ts('ChangePassword.currentWrong') };
    if (code === CODES.twoStepCodeIncorrect) {
      return { factor: wrongCodeMessage(error, (key, values) => ts(`TwoStep.${key}`, values)) };
    }
    if (code === CODES.accountLocked) return { form: ts('TwoStep.locked') };
    return { form: t('failed') };
  };

  const submit = () => {
    const next: FieldErrors = {};
    if (hasPassword && !password) next.password = tc('passwordRequired');
    if (isRecovery ? !factor.trim() : !SIX_DIGITS.test(factor)) {
      next.factor = isRecovery ? t('recoveryRequired') : t('codeRequired');
    }
    setErrors(next);
    if (next.password || next.factor) return;
    turnOff.mutate(
      {
        ...(hasPassword ? { password } : {}),
        ...(isRecovery ? { recoveryCode: factor.trim() } : { code: factor }),
      },
      {
        onSuccess: onTurnedOff,
        onError: (error) => {
          // Already off (turned off elsewhere): the same end result.
          if (isApiError(error) && error.code === CODES.twoStepNotOn) {
            onTurnedOff();
            return;
          }
          const problem = errorsFor(error);
          setErrors(problem);
          if (problem.factor) setFactor('');
        },
      },
    );
  };

  return (
    <Popup
      open={open}
      title={t('title')}
      description={hasPassword ? t('body') : t('bodyNoPassword')}
      onDismiss={isBusy ? undefined : onCancel}
      isAlert
    >
      <PopupForm
        onSubmit={submit}
        onCancel={onCancel}
        cancelLabel={t('keep')}
        submitLabel={t('submit')}
        submittingLabel={t('submitting')}
        isSubmitting={isBusy}
        tone="danger"
        isCancelFirst
      >
        {errors.form ? (
          <Note tone="warning" icon="alert">
            <span role="alert">{errors.form}</span>
          </Note>
        ) : null}
        {hasPassword ? (
          <PasswordField
            appearance="outline"
            label={tc('passwordLabel')}
            placeholder={tc('passwordPlaceholder')}
            autoComplete="current-password"
            showLabel={tc('show')}
            hideLabel={tc('hide')}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (errors.password) setErrors({ ...errors, password: undefined });
            }}
            error={errors.password ?? null}
            disabled={isBusy}
          />
        ) : null}
        <SecondFactorField
          isRecovery={isRecovery}
          value={factor}
          onChange={(value) => {
            setFactor(value);
            if (errors.factor) setErrors({ ...errors, factor: undefined });
          }}
          onSwitch={() => {
            setIsRecovery((current) => !current);
            setFactor('');
            setErrors({ ...errors, factor: undefined });
          }}
          error={errors.factor ?? null}
          disabled={isBusy}
          codeLabel={t('code')}
        />
      </PopupForm>
    </Popup>
  );
}
