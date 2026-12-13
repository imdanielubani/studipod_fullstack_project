'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { TextField } from '@/components/ui/text-field';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { NAME_MAX, type SettingsPreview } from '../../lib/sample-settings';
import { useSettingsStore, type Personal } from '../../lib/settings-store';
import { ChangeEmailDialog } from '../dialogs/change-email-dialog';
import {
  FormActions,
  Hint,
  Pill,
  SaveErrorBanner,
  SettingsCard,
  TextButton,
  useSaveFlow,
  useSettingsToast,
} from '../settings-ui';

type Draft = Pick<Personal, 'firstName' | 'lastName' | 'mobile' | 'registration'>;

const draftOf = (personal: Personal): Draft => ({
  firstName: personal.firstName,
  lastName: personal.lastName,
  mobile: personal.mobile,
  registration: personal.registration,
});

function nameError(value: string, requiredMessage: string, tooLong: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return requiredMessage;
  return trimmed.length > NAME_MAX ? tooLong : null;
}

/**
 * Personal information (design "Settings — personal information"): names (others see the
 * full name, as everywhere in the app), the log-in email with its verification state, an optional
 * mobile number (not used yet) and an optional registration number (never shown).
 */
export function PersonalInformation({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Personal');
  const toast = useSettingsToast();
  const titleId = useId();
  const saved = useSettingsStore((state) => state.personal);
  const update = useSettingsStore((state) => state.update);
  const [draft, setDraft] = useState<Draft>(() => draftOf(saved));
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const [isEmailOpen, setIsEmailOpen] = useState(false);

  const { isSaving, isError, save } = useSaveFlow({
    shouldFailFirst: preview === 'error',
    onSaved: () => {
      const clean = {
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        mobile: draft.mobile.trim(),
        registration: draft.registration.trim(),
      };
      update('personal', clean);
      setDraft(clean);
      setHasTriedSave(false);
    },
  });

  const tooLong = t('nameTooLong', { max: NAME_MAX });
  const firstError = hasTriedSave
    ? nameError(draft.firstName, t('firstNameRequired'), tooLong)
    : null;
  const lastError = hasTriedSave ? nameError(draft.lastName, t('lastNameRequired'), tooLong) : null;
  const isPristine = JSON.stringify(draft) === JSON.stringify(draftOf(saved));
  const shownAs = [
    draft.firstName.trim() || saved.firstName,
    draft.lastName.trim() || saved.lastName,
  ]
    .filter(Boolean)
    .join(' ');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSave(true);
    const hasErrors =
      nameError(draft.firstName, '', '') !== null || nameError(draft.lastName, '', '') !== null;
    if (hasErrors) {
      focusWithoutKeyboard(
        document.querySelector<HTMLInputElement>('[data-settings-form] [aria-invalid="true"]'),
      );
      return;
    }
    save();
  };

  const set = (key: keyof Draft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="flex flex-col gap-4">
      {isError ? <SaveErrorBanner onRetry={save} isRetrying={isSaving} /> : null}
      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId} isPlainOnPhone>
        <form
          data-settings-form
          noValidate
          aria-labelledby={titleId}
          onSubmit={submit}
          className="flex flex-col gap-4 md:gap-5"
        >
          <div className="flex flex-col gap-4 @md:flex-row">
            <TextField
              appearance="outline"
              label={t('firstName')}
              autoComplete="given-name"
              value={draft.firstName}
              onChange={(event) => set('firstName')(event.target.value)}
              error={firstError}
              className="@md:flex-1"
            />
            <TextField
              appearance="outline"
              label={t('lastName')}
              autoComplete="family-name"
              value={draft.lastName}
              onChange={(event) => set('lastName')(event.target.value)}
              error={lastError}
              footer={lastError ? null : <Hint>{t('shownAs', { name: shownAs })}</Hint>}
              className="@md:flex-1"
            />
          </div>

          <TextField
            appearance="outline"
            label={t('email')}
            type="email"
            readOnly
            value={saved.email}
            trailing={
              saved.pendingEmail ? (
                <Pill tone="warning">{t('waiting')}</Pill>
              ) : (
                <Pill tone="success" icon="check">
                  {t('verified')}
                </Pill>
              )
            }
            footer={<EmailFooter onChange={() => setIsEmailOpen(true)} />}
          />

          <div className="hidden md:flex">
            <TextField
              appearance="outline"
              label={t('mobile')}
              type="tel"
              autoComplete="tel"
              placeholder={t('mobilePlaceholder')}
              value={draft.mobile}
              onChange={(event) => set('mobile')(event.target.value)}
              footer={<Hint>{t('mobileHint')}</Hint>}
            />
          </div>

          <TextField
            appearance="outline"
            label={t('registration')}
            autoComplete="off"
            placeholder={t('registrationPlaceholder')}
            value={draft.registration}
            onChange={(event) => set('registration')(event.target.value)}
            footer={
              <Hint>
                <span className="md:hidden">{t('registrationHintShort')}</span>
                <span className="max-md:hidden">{t('registrationHint')}</span>
              </Hint>
            }
          />

          <FormActions
            isSaving={isSaving}
            isPristine={isPristine}
            onCancel={() => {
              setDraft(draftOf(saved));
              setHasTriedSave(false);
            }}
          />
        </form>
      </SettingsCard>

      <ChangeEmailDialog
        open={isEmailOpen}
        currentEmail={saved.email}
        onCancel={() => setIsEmailOpen(false)}
        onSent={(email) => {
          setIsEmailOpen(false);
          update('personal', { pendingEmail: email });
          toast('settings-email', t('ChangeEmail.sentTitle'), t('ChangeEmail.sentBody', { email }));
        }}
      />
    </div>
  );
}

function EmailFooter({ onChange }: { onChange: () => void }) {
  const t = useTranslations('Settings.Personal');
  const toast = useSettingsToast();
  const personal = useSettingsStore((state) => state.personal);
  const update = useSettingsStore((state) => state.update);

  if (personal.pendingEmail) {
    const pending = personal.pendingEmail;
    return (
      <div className="flex animate-fade-in flex-col gap-1">
        <Hint>{t('pending', { pending, email: personal.email })}</Hint>
        <p className="flex items-center gap-2 text-caption text-fg-tertiary">
          <TextButton
            className="text-caption"
            onClick={() =>
              toast(
                'settings-email',
                t('ChangeEmail.resentTitle'),
                t('ChangeEmail.resentBody', { email: pending }),
              )
            }
          >
            {t('resend')}
          </TextButton>
          <span aria-hidden>·</span>
          <TextButton
            className="text-caption"
            onClick={() => {
              update('personal', { pendingEmail: null });
              toast(
                'settings-email',
                t('ChangeEmail.cancelledTitle'),
                t('ChangeEmail.cancelledBody', { email: personal.email }),
              );
            }}
          >
            {t('cancelChange')}
          </TextButton>
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Hint className="max-md:hidden">{t('emailHint')}</Hint>
      <TextButton className="text-caption" onClick={onChange} aria-haspopup="dialog">
        {t('changeEmail')}
      </TextButton>
    </div>
  );
}
