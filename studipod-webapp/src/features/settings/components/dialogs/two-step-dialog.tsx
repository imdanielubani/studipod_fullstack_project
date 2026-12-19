'use client';

import { useTranslations } from 'next-intl';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';

import { Button, Spinner } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { isApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import { ACCOUNT_ERROR_CODES as CODES, type TwoStepEnabled } from '../../api/account';
import { useConfirmTwoStepSetup, useStartTwoStepSetup } from '../../hooks/use-account';
import { Note } from '../settings-ui';
import { Popup, PopupForm } from './popup';
import { copyText, RecoveryCodesPanel } from './recovery-codes-panel';

const CODE_LENGTH = 6;
const SIX_DIGITS = /^\d{6}$/;

type TwoStepDialogProps = { open: boolean; onCancel: () => void; onTurnedOn: () => void };

/** Problems shown under the code field; the rest show as a note above it. */
type FieldProblem = { key: 'codeInvalid' | 'codeWrong' } | { key: 'codeWrongCount'; count: number };
type FormProblem = { key: 'locked' | 'expired' | 'alreadyOn' | 'failed' };
type Problem = FieldProblem | FormProblem;

const isFieldProblem = (problem: Problem): problem is FieldProblem =>
  problem.key === 'codeInvalid' || problem.key === 'codeWrong' || problem.key === 'codeWrongCount';

/** "K7QF2M9L…" in groups of four, easier to type into an app. */
function groupKey(secret: string): string {
  return secret.replace(/(.{4})/g, '$1 ').trim();
}

function problemFor(error: unknown): Problem {
  if (!isApiError(error)) return { key: 'failed' };
  switch (error.code) {
    case CODES.twoStepCodeIncorrect: {
      const left = error.meta['attemptsRemaining'];
      return typeof left === 'number'
        ? { key: 'codeWrongCount', count: left }
        : { key: 'codeWrong' };
    }
    case CODES.accountLocked:
      return { key: 'locked' };
    case CODES.twoStepSetupExpired:
      return { key: 'expired' };
    case CODES.twoStepAlreadyOn:
      return { key: 'alreadyOn' };
    default:
      return { key: 'failed' };
  }
}

/**
 * Turn on two-step verification: scan the QR code (or type the key) in an authenticator app,
 * enter the 6-digit code it shows, then save the recovery codes, which are shown only once.
 * The key comes from the API when the popup opens and is never stored in the browser.
 */
export function TwoStepDialog({ open, onCancel, onTurnedOn }: TwoStepDialogProps) {
  const t = useTranslations('Settings.Security.TwoStep');
  const tc = useTranslations('Settings.Common');
  const email = useSessionStore((state) => state.session?.candidate.email ?? '');
  const setup = useStartTwoStepSetup();
  const confirm = useConfirmTwoStepSetup();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isKeyCopied, setIsKeyCopied] = useState(false);
  const [enabled, setEnabled] = useState<TwoStepEnabled | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setCode('');
      setProblem(null);
      setIsKeyCopied(false);
      setEnabled(null);
      confirm.reset();
    }
  }

  // A new key each time the popup opens (an effect, so a render never sends a request).
  const startSetup = setup.mutate;
  useEffect(() => {
    if (open) startSetup();
  }, [open, startSetup]);

  const details = setup.data;
  const isBusy = confirm.isPending;

  const submit = () => {
    if (!SIX_DIGITS.test(code)) {
      setProblem({ key: 'codeInvalid' });
      return;
    }
    setProblem(null);
    confirm.mutate(code, {
      onSuccess: (result) => setEnabled(result),
      onError: (error) => {
        setProblem(problemFor(error));
        setCode('');
      },
    });
  };

  const fieldError = (() => {
    if (!problem || !isFieldProblem(problem)) return null;
    return problem.key === 'codeWrongCount'
      ? t('codeWrongCount', { count: problem.count })
      : t(problem.key);
  })();

  if (enabled) {
    return (
      // The recovery codes are shown once: closing goes through "I've saved them".
      <Popup open={open} title={t('title')} eyebrow={t('stepCodes')} isAlert>
        <RecoveryCodesPanel
          codes={enabled.recoveryCodes}
          generatedAt={enabled.generatedAt}
          email={email}
          onDone={onTurnedOn}
        />
      </Popup>
    );
  }

  return (
    <Popup
      open={open}
      title={t('title')}
      eyebrow={code ? t('stepCode') : t('step')}
      onDismiss={isBusy ? undefined : onCancel}
    >
      {setup.isError ? (
        <div className="flex animate-enter flex-col gap-4">
          <Note tone="warning" icon="alert">
            <span role="alert">
              {problemFor(setup.error).key === 'alreadyOn' ? t('alreadyOn') : t('startFailed')}
            </span>
          </Note>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" size="md" onClick={onCancel} className="max-md:h-11">
              {tc('cancel')}
            </Button>
            <Button size="md" onClick={() => setup.mutate()} className="max-md:h-11">
              {tc('retry')}
            </Button>
          </div>
        </div>
      ) : (
        <PopupForm
          onSubmit={submit}
          onCancel={onCancel}
          cancelLabel={tc('cancel')}
          submitLabel={t('submit')}
          submittingLabel={t('submitting')}
          isSubmitting={isBusy}
          isSubmitDisabled={!details || problem?.key === 'expired'}
        >
          {details ? (
            <div className="flex animate-enter flex-col items-center gap-3 rounded-xl bg-subtle p-4 sm:flex-row sm:items-start">
              <div className="shrink-0 rounded-lg bg-white p-2">
                <QRCodeSVG
                  value={details.otpauthUri}
                  size={116}
                  level="M"
                  role="img"
                  aria-label={t('qrAlt')}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-2 text-body-sm text-fg-secondary">
                <p>{t('scan')}</p>
                <p>{t('keyLabel')}</p>
                <p className="font-mono break-all text-fg" data-testid="two-step-key">
                  {groupKey(details.secret)}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="gap-1.5 self-center sm:self-start"
                  onClick={() => void copyText(details.secret).then(setIsKeyCopied)}
                >
                  <ShellIcon name={isKeyCopied ? 'check' : 'file'} size={14} />
                  {isKeyCopied ? t('keyCopied') : t('copyKey')}
                </Button>
              </div>
            </div>
          ) : (
            <div
              role="status"
              className="flex items-center justify-center gap-2 rounded-xl bg-subtle p-8 text-body-sm text-fg-secondary"
            >
              <Spinner />
              {t('preparing')}
            </div>
          )}
          {problem && !isFieldProblem(problem) ? (
            <Note tone="warning" icon="alert">
              <span role="alert">{t(problem.key)}</span>
            </Note>
          ) : null}
          <TextField
            appearance="outline"
            label={t('code')}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={CODE_LENGTH}
            value={code}
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
              if (problem && isFieldProblem(problem)) setProblem(null);
            }}
            error={fieldError}
            disabled={isBusy || problem?.key === 'expired'}
            className="[&_input]:font-mono [&_input]:tracking-[0.3em]"
            data-autofocus
          />
        </PopupForm>
      )}
    </Popup>
  );
}
