'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { PasswordField, TextField } from '@/components/ui/text-field';
import { isApiError } from '@/lib/api/api-error';

import { ACCOUNT_ERROR_CODES as CODES } from '../../api/account';
import { useRequestEmailChange, useSendSetPasswordLink } from '../../hooks/use-account';
import { Note } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type ChangeEmailDialogProps = {
  open: boolean;
  currentEmail: string;
  /** False for accounts that only log in with Google or Apple: they set a password first. */
  hasPassword: boolean;
  onCancel: () => void;
  onSent: (email: string) => void;
};

const EMAIL = z.email();

type ServerProblem = { field: 'email' | 'password' | 'form'; message: string };

/**
 * Change your email (design "change email (popup)"): the new address and the password. A link
 * goes to the new address and a notice to the current one, which keeps working until the link
 * is opened. Accounts without a password are offered a link to set one first, sent to the
 * current address (that proves it is theirs).
 */
export function ChangeEmailDialog({
  open,
  currentEmail,
  hasPassword,
  onCancel,
  onSent,
}: ChangeEmailDialogProps) {
  const t = useTranslations('Settings.Personal.ChangeEmail');
  const tc = useTranslations('Settings.Common');
  const request = useRequestEmailChange();
  const setPassword = useSendSetPasswordLink();
  const [email, setEmail] = useState('');
  const [password, setPasswordValue] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<ServerProblem | null>(null);
  const [isLinkSent, setIsLinkSent] = useState(false);
  // Each opening starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setEmail('');
      setPasswordValue('');
      setHasTried(false);
      setProblem(null);
      setIsLinkSent(false);
    }
  }

  const isBusy = request.isPending || setPassword.isPending;
  const trimmed = email.trim();
  const emailError = !EMAIL.safeParse(trimmed).success
    ? t('invalid')
    : trimmed.toLowerCase() === currentEmail.toLowerCase()
      ? t('same')
      : null;
  const passwordError = password ? null : tc('passwordRequired');

  const problemFor = (error: unknown): ServerProblem => {
    const code = isApiError(error) ? error.code : null;
    if (code === CODES.passwordIncorrect) return { field: 'password', message: t('passwordWrong') };
    if (code === CODES.emailAlreadyRegistered) return { field: 'email', message: t('taken') };
    if (code === CODES.emailUnchanged) return { field: 'email', message: t('same') };
    if (code === CODES.accountLocked) return { field: 'form', message: t('locked') };
    return { field: 'form', message: t('failed') };
  };

  if (!hasPassword) {
    return (
      <Popup
        open={open}
        title={t('ssoTitle')}
        description={t('ssoBody', { email: currentEmail })}
        onDismiss={isBusy ? undefined : onCancel}
      >
        <PopupForm
          onSubmit={() =>
            setPassword.mutate(currentEmail, {
              onSuccess: () => setIsLinkSent(true),
              onError: () => setProblem({ field: 'form', message: t('failed') }),
            })
          }
          onCancel={onCancel}
          cancelLabel={isLinkSent ? tc('close') : tc('cancel')}
          submitLabel={t('ssoSend')}
          submittingLabel={t('ssoSending')}
          isSubmitting={setPassword.isPending}
          isSubmitDisabled={isLinkSent}
          isCancelFirst
        >
          {isLinkSent ? (
            <Note tone="success" icon="check-circle" title={t('ssoSentTitle')}>
              <span role="status">{t('ssoSentBody', { email: currentEmail })}</span>
            </Note>
          ) : null}
          {problem ? (
            <Note tone="warning" icon="alert">
              <span role="alert">{problem.message}</span>
            </Note>
          ) : null}
        </PopupForm>
      </Popup>
    );
  }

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
          setProblem(null);
          if (emailError || passwordError) return;
          request.mutate(
            { newEmail: trimmed, password },
            {
              onSuccess: (pending) => onSent(pending.email),
              onError: (error) => setProblem(problemFor(error)),
            },
          );
        }}
        onCancel={onCancel}
        cancelLabel={tc('cancel')}
        submitLabel={t('send')}
        submittingLabel={t('sending')}
        isSubmitting={request.isPending}
      >
        <TextField
          appearance="outline"
          label={t('newEmail')}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t('newEmailPlaceholder')}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (problem?.field === 'email') setProblem(null);
          }}
          error={
            hasTried ? (emailError ?? (problem?.field === 'email' ? problem.message : null)) : null
          }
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
          onChange={(event) => {
            setPasswordValue(event.target.value);
            if (problem?.field === 'password') setProblem(null);
          }}
          error={
            hasTried
              ? (passwordError ?? (problem?.field === 'password' ? problem.message : null))
              : null
          }
          disabled={isBusy}
        />
        {problem?.field === 'form' ? (
          <Note tone="warning" icon="alert">
            <span role="alert">{problem.message}</span>
          </Note>
        ) : null}
      </PopupForm>
    </Popup>
  );
}
