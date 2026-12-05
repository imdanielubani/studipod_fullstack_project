'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';

import { SAMPLE_TWO_STEP_KEY, TWO_STEP_CODE } from '../../lib/sample-settings';
import { useSampleRequest } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type TwoStepDialogProps = { open: boolean; onCancel: () => void; onTurnedOn: () => void };

/**
 * Turn on two-step verification (design "two-step setup (popup)"): scan the code (or type
 * the key) in an authenticator app, then enter the 6-digit code it shows. The code here is a
 * sample: any six digits turn it on.
 */
export function TwoStepDialog({ open, onCancel, onTurnedOn }: TwoStepDialogProps) {
  const t = useTranslations('Settings.Security.TwoStep');
  const tc = useTranslations('Settings.Common');
  const { isBusy, run } = useSampleRequest();
  const [code, setCode] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setCode('');
      setHasTried(false);
    }
  }

  const isValid = TWO_STEP_CODE.test(code);

  return (
    <Popup
      open={open}
      title={t('title')}
      eyebrow={code ? t('stepCode') : t('step')}
      onDismiss={isBusy ? undefined : onCancel}
    >
      <PopupForm
        onSubmit={() => {
          setHasTried(true);
          if (isValid) run(onTurnedOn);
        }}
        onCancel={onCancel}
        cancelLabel={tc('cancel')}
        submitLabel={t('submit')}
        submittingLabel={t('submitting')}
        isSubmitting={isBusy}
      >
        <div className="flex flex-col items-center gap-3 rounded-xl bg-subtle p-4 sm:flex-row sm:items-start">
          <Image
            src="/images/settings/two-step-qr-sample.svg"
            alt={t('qrAlt')}
            width={132}
            height={132}
            unoptimized
            className="size-[132px] shrink-0 rounded-lg bg-surface p-2"
          />
          <div className="flex min-w-0 flex-col gap-2 text-body-sm text-fg-secondary">
            <p>{t('scan')}</p>
            <p className="font-mono break-words text-fg">
              {t('key', { key: SAMPLE_TWO_STEP_KEY })}
            </p>
          </div>
        </div>
        <TextField
          appearance="outline"
          label={t('code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          error={hasTried && !isValid ? t('codeInvalid') : null}
          disabled={isBusy}
          className="[&_input]:font-mono [&_input]:tracking-[0.3em]"
          data-autofocus
        />
      </PopupForm>
    </Popup>
  );
}
