'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { PasswordField } from '@/components/ui/text-field';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import {
  DEACTIVATION_ANSWER_DAYS,
  DEACTIVATION_DETAILS_MAX,
  DEACTIVATION_ERROR_CODES,
  DEACTIVATION_REASONS,
  type DeactivationReason,
  type DeactivationRequest,
} from '../../api';
import { useRequestDeactivation } from '../../hooks/use-deactivation';
import { Note } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type DeleteAccountDialogProps = {
  open: boolean;
  /** Ask for the password (accounts that only use Google or Apple don't have one). */
  needsPassword: boolean;
  onCancel: () => void;
  onSent: (request: DeactivationRequest) => void;
};

type Problem = 'password' | 'locked' | 'failed' | null;

function problemOf(error: unknown): Exclude<Problem, null> {
  if (!isApiError(error)) return 'failed';
  if (error.code === DEACTIVATION_ERROR_CODES.passwordIncorrect) return 'password';
  if (error.code === DEACTIVATION_ERROR_CODES.accountLocked) return 'locked';
  return 'failed';
}

/**
 * Delete your account? A reason (required), anything else (optional) and the password.
 * Sending asks StudiPod; nothing is deleted until StudiPod answers. Keep my account is
 * focused first.
 */
export function DeleteAccountDialog({
  open,
  needsPassword,
  onCancel,
  onSent,
}: DeleteAccountDialogProps) {
  const t = useTranslations('Settings.Delete');
  const tc = useTranslations('Settings.Common');
  const detailsId = useId();
  const send = useRequestDeactivation();
  const [reason, setReason] = useState<DeactivationReason | ''>('');
  const [details, setDetails] = useState('');
  const [password, setPassword] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setReason('');
      setDetails('');
      setPassword('');
      setHasTried(false);
      setProblem(null);
    }
  }

  const isBusy = send.isPending;
  const reasonError = hasTried && !reason ? t('Dialog.reasonRequired') : null;
  const passwordError =
    problem === 'password'
      ? t('Dialog.passwordIncorrect')
      : hasTried && needsPassword && !password
        ? tc('passwordRequired')
        : null;

  const submit = () => {
    setHasTried(true);
    if (!reason || (needsPassword && !password)) return;
    setProblem(null);
    send.mutate(
      {
        reason,
        details: details.trim() || undefined,
        password: needsPassword ? password : undefined,
      },
      { onSuccess: onSent, onError: (error) => setProblem(problemOf(error)) },
    );
  };

  return (
    <Popup
      open={open}
      title={t('Dialog.title')}
      description={t('Dialog.body', { days: DEACTIVATION_ANSWER_DAYS })}
      onDismiss={isBusy ? undefined : onCancel}
      isAlert
    >
      <PopupForm
        onSubmit={submit}
        onCancel={onCancel}
        cancelLabel={t('Dialog.keep')}
        submitLabel={t('Dialog.submit')}
        submittingLabel={t('Dialog.submitting')}
        isSubmitting={isBusy}
        isSubmitDisabled={problem === 'locked'}
        tone="danger"
        isCancelFirst
      >
        <SelectField
          appearance="outline"
          label={t('Dialog.reasonLabel')}
          placeholder={t('Dialog.reasonPlaceholder')}
          sheetTitle={t('Dialog.reasonLabel')}
          closeLabel={tc('close')}
          options={DEACTIVATION_REASONS.map((value) => ({
            value,
            label: t(`reasons.${value}`),
          }))}
          value={reason}
          onChange={(value) => setReason(value as DeactivationReason)}
          error={reasonError}
          disabled={isBusy}
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
            {t('Dialog.detailsLabel')}
          </label>
          <textarea
            id={detailsId}
            rows={3}
            maxLength={DEACTIVATION_DETAILS_MAX}
            placeholder={t('Dialog.detailsPlaceholder')}
            value={details}
            disabled={isBusy}
            onChange={(event) => setDetails(event.target.value)}
            className={cn(
              'min-h-[88px] w-full resize-y rounded-md border border-line-strong bg-surface px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
              'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
            )}
          />
        </div>

        {needsPassword ? (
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
              if (problem === 'password') setProblem(null);
            }}
            error={passwordError}
            disabled={isBusy || problem === 'locked'}
          />
        ) : null}

        {problem === 'locked' ? (
          <Note tone="warning" icon="clock">
            {t('Dialog.locked')}
          </Note>
        ) : null}
        {problem === 'failed' ? (
          <div role="alert">
            <Note tone="warning" icon="alert">
              {t('Dialog.failed')}
            </Note>
          </div>
        ) : null}
      </PopupForm>
    </Popup>
  );
}
