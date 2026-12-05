'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { PasswordField } from '@/components/ui/text-field';

import { PASSWORD_MIN } from '../../lib/sample-settings';
import { Note, useSampleRequest } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type ChangePasswordDialogProps = { open: boolean; onCancel: () => void; onChanged: () => void };

type Fields = { current: string; next: string; confirm: string };
const EMPTY: Fields = { current: '', next: '', confirm: '' };

/** Errors for the three fields; a reused password is the current one typed again. */
export function passwordErrors(fields: Fields) {
  return {
    current: fields.current ? null : ('currentRequired' as const),
    next:
      fields.next.length < PASSWORD_MIN
        ? ('tooShort' as const)
        : fields.next === fields.current
          ? ('reused' as const)
          : null,
    confirm: fields.confirm === fields.next ? null : ('mismatch' as const),
  };
}

/**
 * Change your password (design "change password (popup)"): the current password, a new one
 * of at least 10 characters, and the new one again. Other devices are logged out after.
 */
export function ChangePasswordDialog({ open, onCancel, onChanged }: ChangePasswordDialogProps) {
  const t = useTranslations('Settings.Security.ChangePassword');
  const tc = useTranslations('Settings.Common');
  const { isBusy, run } = useSampleRequest();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [hasTried, setHasTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setFields(EMPTY);
      setHasTried(false);
    }
  }

  const errors = passwordErrors(fields);
  const isStrong = !errors.next;
  const shown = (key: keyof Fields) => (hasTried && errors[key] ? t(errors[key]!) : null);
  const set = (key: keyof Fields) => (value: string) =>
    setFields((current) => ({ ...current, [key]: value }));
  const common = {
    appearance: 'outline' as const,
    showLabel: tc('show'),
    hideLabel: tc('hide'),
    disabled: isBusy,
  };

  return (
    <Popup open={open} title={t('title')} onDismiss={isBusy ? undefined : onCancel}>
      <PopupForm
        onSubmit={() => {
          setHasTried(true);
          if (errors.current || errors.next || errors.confirm) return;
          run(onChanged);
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
          footer={
            shown('next') ? null : isStrong && fields.next ? (
              <FieldMessage tone="neutral" className="text-success-fg">
                {t('strong')}
              </FieldMessage>
            ) : (
              <FieldMessage tone="neutral">{t('newHint')}</FieldMessage>
            )
          }
        />
        <PasswordField
          {...common}
          label={t('confirm')}
          autoComplete="new-password"
          value={fields.confirm}
          onChange={(event) => set('confirm')(event.target.value)}
          error={shown('confirm')}
        />
        <Note tone="neutral" icon="info">
          {t('note')}
        </Note>
      </PopupForm>
    </Popup>
  );
}
