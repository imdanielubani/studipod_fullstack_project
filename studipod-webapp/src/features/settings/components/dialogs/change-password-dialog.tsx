'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PasswordField } from '@/components/ui/text-field';
import { PasswordRules } from '@/features/authentication/components/password-rules';
import { meetsPasswordRules } from '@/features/authentication/lib/password';
import { isApiError } from '@/lib/api/api-error';

import { ACCOUNT_ERROR_CODES as CODES, type PasswordChanged } from '../../api/account';
import { useChangePassword } from '../../hooks/use-account';
import { Note } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type ChangePasswordDialogProps = {
  open: boolean;
  onCancel: () => void;
  onChanged: (result: PasswordChanged) => void;
};

type Fields = { current: string; next: string; confirm: string };
const EMPTY: Fields = { current: '', next: '', confirm: '' };

/**
 * Errors for the three fields. The new password follows the sign-up rule (8 or more
 * characters with a letter, a number and a special character) and can't be the current one.
 */
export function passwordErrors(fields: Fields) {
  return {
    current: fields.current ? null : ('currentRequired' as const),
    next: !meetsPasswordRules(fields.next)
      ? ('weak' as const)
      : fields.next === fields.current
        ? ('reused' as const)
        : null,
    confirm: fields.confirm === fields.next ? null : ('mismatch' as const),
  };
}

type ServerProblem = {
  field: 'current' | 'next' | 'form';
  key: 'currentWrong' | 'reused' | 'locked' | 'failed';
};

/**
 * Change your password (design "change password (popup)"): the current password, a new one
 * meeting the sign-up rules, and the new one again. This device stays logged in; every other
 * device is logged out and a "password changed" email is sent.
 */
export function ChangePasswordDialog({ open, onCancel, onChanged }: ChangePasswordDialogProps) {
  const t = useTranslations('Settings.Security.ChangePassword');
  const tc = useTranslations('Settings.Common');
  const change = useChangePassword();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<ServerProblem | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setFields(EMPTY);
      setHasTried(false);
      setProblem(null);
    }
  }

  const isBusy = change.isPending;
  const errors = passwordErrors(fields);
  const shown = (key: keyof Fields) => {
    if (hasTried && errors[key]) return t(errors[key]!);
    return problem?.field === key ? t(problem.key) : null;
  };
  const set = (key: keyof Fields) => (value: string) => {
    if (problem?.field === key) setProblem(null);
    setFields((current) => ({ ...current, [key]: value }));
  };
  const common = {
    appearance: 'outline' as const,
    showLabel: tc('show'),
    hideLabel: tc('hide'),
    disabled: isBusy,
  };

  const problemFor = (error: unknown): ServerProblem => {
    const code = isApiError(error) ? error.code : null;
    if (code === CODES.passwordIncorrect) return { field: 'current', key: 'currentWrong' };
    if (code === CODES.passwordReused) return { field: 'next', key: 'reused' };
    if (code === CODES.accountLocked) return { field: 'form', key: 'locked' };
    return { field: 'form', key: 'failed' };
  };

  return (
    <Popup open={open} title={t('title')} onDismiss={isBusy ? undefined : onCancel}>
      <PopupForm
        onSubmit={() => {
          setHasTried(true);
          setProblem(null);
          if (errors.current || errors.next || errors.confirm) return;
          change.mutate(
            { currentPassword: fields.current, newPassword: fields.next },
            { onSuccess: onChanged, onError: (error) => setProblem(problemFor(error)) },
          );
        }}
        onCancel={onCancel}
        cancelLabel={tc('cancel')}
        submitLabel={t('submit')}
        submittingLabel={t('submitting')}
        isSubmitting={isBusy}
      >
        <PasswordField
          {...common}
          label={t('current')}
          autoComplete="current-password"
          value={fields.current}
          onChange={(event) => set('current')(event.target.value)}
          error={shown('current')}
          data-autofocus
        />
        <PasswordField
          {...common}
          label={t('new')}
          autoComplete="new-password"
          value={fields.next}
          onChange={(event) => set('next')(event.target.value)}
          error={shown('next')}
          footer={<PasswordRules password={fields.next} showErrors={hasTried} />}
        />
        <PasswordField
          {...common}
          label={t('confirm')}
          autoComplete="new-password"
          value={fields.confirm}
          onChange={(event) => set('confirm')(event.target.value)}
          error={shown('confirm')}
        />
        {problem?.field === 'form' ? (
          <Note tone="warning" icon="alert">
            <span role="alert">{t(problem.key)}</span>
          </Note>
        ) : (
          <Note tone="neutral" icon="info">
            {t('note')}
          </Note>
        )}
      </PopupForm>
    </Popup>
  );
}
