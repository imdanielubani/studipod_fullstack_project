'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { IconBadge } from '@/components/ui/icon-badge';
import { PasswordField, TextField } from '@/components/ui/text-field';
import { ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { AUTH_ERROR_CODES, loadAuthApi } from '../api';
import { classifyAuthError, type AuthFailure } from '../lib/errors';
import { DELETE_CONFIRMATION_WORD } from '../schemas/auth-schemas';
import { TextLink } from './auth-parts';
import { FailureAlert } from './failure-alert';

type DeleteAccountDialogProps = { open: boolean; onClose: () => void };

type Problem = { kind: 'wrong-password' } | { kind: 'failure'; failure: AuthFailure };

/**
 * Delete account (design 10 · Delete account): Empty (button off), Ready, Wrong password,
 * Deleting. Opened from Settings › Data & deletion. The button stays off until "DELETE" is
 * typed exactly and a password is entered.
 */
export function DeleteAccountDialog({ open, onClose }: DeleteAccountDialogProps) {
  const t = useTranslations('Auth.DeleteAccount');
  const tc = useTranslations('Auth.Common');
  const router = useRouter();
  const titleId = useId();
  const bodyId = useId();
  const helperId = useId();
  const email = useSessionStore((state) => state.session?.candidate.email ?? null);
  const setDeletedEmail = useSessionStore((state) => state.setDeletedEmail);
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const passwordRef = useRef<HTMLInputElement>(null);
  const isReady = confirmation === DELETE_CONFIRMATION_WORD && password.length > 0;

  // Fields are disabled while deleting; return focus to the password if it was wrong.
  useEffect(() => {
    if (!isDeleting && problem?.kind === 'wrong-password') passwordRef.current?.focus();
  }, [problem, isDeleting]);

  const close = () => {
    setConfirmation('');
    setPassword('');
    setProblem(null);
    onClose();
  };

  const deleteAccount = async () => {
    if (!isReady) return;
    setIsDeleting(true);
    setProblem(null);
    try {
      const api = await loadAuthApi();
      await api.deleteAccount({ password });
      setDeletedEmail(email ?? '');
      router.replace(ROUTES.accountDeleted);
    } catch (error: unknown) {
      const failure = classifyAuthError(error);
      setProblem(
        failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.passwordIncorrect
          ? { kind: 'wrong-password' }
          : { kind: 'failure', failure },
      );
      setIsDeleting(false);
    }
  };

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isDeleting ? undefined : close}
      isAlert
    >
      <div className="flex flex-col gap-4">
        <IconBadge icon="/icons/ui/trash-22-danger.svg" size="sm" tone="danger" />
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body')}
        </p>
      </div>
      <p className="flex flex-wrap gap-1 text-body-sm">
        <span className="text-fg-secondary">{t('copyLead')}</span>
        <TextLink href={ROUTES.settingsData} className="font-medium">
          {t('copyLink')}
        </TextLink>
      </p>

      {problem?.kind === 'wrong-password' ? (
        <Alert tone="danger" title={t('wrongTitle')}>
          {t('wrongBody')}
        </Alert>
      ) : null}
      {problem?.kind === 'failure' ? <FailureAlert failure={problem.failure} /> : null}

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void deleteAccount();
        }}
        className="flex flex-col gap-4 lg:gap-5"
      >
        <TextField
          label={t('confirmLabel')}
          placeholder={t('confirmWord')}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          disabled={isDeleting}
        />
        <PasswordField
          label={t('passwordLabel')}
          placeholder={tc('passwordPlaceholder')}
          showLabel={tc('show')}
          hideLabel={tc('hide')}
          autoComplete="current-password"
          ref={passwordRef}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (problem?.kind === 'wrong-password') setProblem(null);
          }}
          disabled={isDeleting}
          isInvalid={problem?.kind === 'wrong-password'}
          aria-describedby={helperId}
          footer={
            <FieldMessage id={helperId} tone="neutral" className="text-fg-secondary">
              {t('ssoHelper')}
            </FieldMessage>
          }
        />
        <DialogActions>
          <Button variant="secondary" onClick={close} disabled={isDeleting}>
            {t('cancel')}
          </Button>
          <Button
            type="submit"
            variant="danger"
            disabled={!isReady}
            isLoading={isDeleting}
            loadingLabel={t('confirming')}
          >
            {t('confirm')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
