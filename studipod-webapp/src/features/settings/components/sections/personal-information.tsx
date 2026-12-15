'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { TextField } from '@/components/ui/text-field';
import { isApiError } from '@/lib/api/api-error';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { ACCOUNT_ERROR_CODES, type Account, type AccountChange } from '../../api/account';
import {
  useAccount,
  useCancelEmailChange,
  useResendEmailChange,
  useUpdateAccount,
} from '../../hooks/use-account';
import { NAME_MAX, SAVE_ERROR_REFERENCE, type SettingsPreview } from '../../lib/sample-settings';
import { ChangeEmailDialog } from '../dialogs/change-email-dialog';
import {
  FormActions,
  Hint,
  Pill,
  SaveErrorBanner,
  SettingsCard,
  SettingsSkeleton,
  TextButton,
  useSettingsToast,
} from '../settings-ui';
import { LoadFailed } from './load-failed';

type Draft = { firstName: string; lastName: string; mobile: string };

const draftOf = (account: Account): Draft => ({
  firstName: account.firstName,
  lastName: account.lastName,
  mobile: account.mobile ?? '',
});

function nameError(value: string, requiredMessage: string, tooLong: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return requiredMessage;
  return trimmed.length > NAME_MAX ? tooLong : null;
}

/** Only the fields that differ from what is saved. */
export function accountChange(draft: Draft, saved: Account): AccountChange {
  const change: AccountChange = {};
  const firstName = draft.firstName.trim();
  const lastName = draft.lastName.trim();
  const mobile = draft.mobile.trim();
  if (firstName !== saved.firstName) change.firstName = firstName;
  if (lastName !== saved.lastName) change.lastName = lastName;
  if (mobile !== (saved.mobile ?? '')) change.mobile = mobile || null;
  return change;
}

/** "United Kingdom" for "GB", in the app's language. */
function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en-GB'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Personal information (design "Settings — personal information"): names (others see the full
 * name, as everywhere in the app), the log-in email with its verification state and any change
 * waiting for its link, and an optional mobile number that is never shown to other candidates.
 * Saved to the account; a new name shows across the app straight away.
 */
export function PersonalInformation({ preview }: { preview: SettingsPreview }) {
  const account = useAccount();
  if (account.isPending) return <SettingsSkeleton />;
  if (account.isError) return <LoadFailed onRetry={() => void account.refetch()} />;
  return <PersonalForm account={account.data} preview={preview} />;
}

function PersonalForm({ account, preview }: { account: Account; preview: SettingsPreview }) {
  const t = useTranslations('Settings.Personal');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const titleId = useId();
  const update = useUpdateAccount();
  const [draft, setDraft] = useState<Draft>(() => draftOf(account));
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [failure, setFailure] = useState<'preview' | 'real' | null>(null);
  const [hasFailedPreview, setHasFailedPreview] = useState(false);

  const tooLong = t('nameTooLong', { max: NAME_MAX });
  const firstError = hasTriedSave
    ? nameError(draft.firstName, t('firstNameRequired'), tooLong)
    : null;
  const lastError = hasTriedSave ? nameError(draft.lastName, t('lastNameRequired'), tooLong) : null;
  const change = accountChange(draft, account);
  const isPristine = Object.keys(change).length === 0;
  const shownAs = [
    draft.firstName.trim() || account.firstName,
    draft.lastName.trim() || account.lastName,
  ]
    .filter(Boolean)
    .join(' ');

  const save = () => {
    // The `error` preview fails the first save, as designed.
    if (preview === 'error' && !hasFailedPreview) {
      setHasFailedPreview(true);
      setFailure('preview');
      return;
    }
    update.mutate(change, {
      onSuccess: (saved) => {
        setFailure(null);
        setMobileError(null);
        setHasTriedSave(false);
        setDraft(draftOf(saved));
        toast('settings-saved', tc('savedTitle'), tc('savedBody'));
      },
      onError: (error) => {
        if (isApiError(error) && error.code === ACCOUNT_ERROR_CODES.mobileInvalid) {
          setFailure(null);
          setMobileError(t('mobileInvalid'));
          focusWithoutKeyboard(document.querySelector<HTMLInputElement>('[data-mobile-field]'));
          return;
        }
        setFailure('real');
      },
    });
  };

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
    if (isPristine) return;
    save();
  };

  const set = (key: keyof Draft) => (value: string) => {
    if (key === 'mobile') setMobileError(null);
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const mobileHint = account.homeCountry
    ? t('mobileHintHome', { country: countryName(account.homeCountry) })
    : t('mobileHint');

  return (
    <div className="flex flex-col gap-4">
      {failure ? (
        <SaveErrorBanner
          onRetry={save}
          isRetrying={update.isPending}
          reference={failure === 'preview' ? SAVE_ERROR_REFERENCE : null}
        />
      ) : null}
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
            value={account.email}
            trailing={
              account.pendingEmail ? (
                <Pill tone="warning">{t('waiting')}</Pill>
              ) : account.emailVerified ? (
                <Pill tone="success" icon="check">
                  {t('verified')}
                </Pill>
              ) : (
                <Pill tone="warning">{t('notVerified')}</Pill>
              )
            }
            footer={<EmailFooter account={account} onChange={() => setIsEmailOpen(true)} />}
          />

          <TextField
            appearance="outline"
            label={t('mobile')}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={t('mobilePlaceholder')}
            value={draft.mobile}
            onChange={(event) => set('mobile')(event.target.value)}
            error={mobileError}
            footer={mobileError ? null : <Hint>{mobileHint}</Hint>}
            data-mobile-field
          />

          <FormActions
            isSaving={update.isPending}
            isPristine={isPristine}
            onCancel={() => {
              setDraft(draftOf(account));
              setHasTriedSave(false);
              setMobileError(null);
            }}
          />
        </form>
      </SettingsCard>

      <ChangeEmailDialog
        open={isEmailOpen}
        currentEmail={account.email}
        hasPassword={account.hasPassword}
        onCancel={() => setIsEmailOpen(false)}
        onSent={(email) => {
          setIsEmailOpen(false);
          toast('settings-email', t('ChangeEmail.sentTitle'), t('ChangeEmail.sentBody', { email }));
        }}
      />
    </div>
  );
}

function EmailFooter({ account, onChange }: { account: Account; onChange: () => void }) {
  const t = useTranslations('Settings.Personal');
  const toast = useSettingsToast();
  const resend = useResendEmailChange();
  const cancel = useCancelEmailChange();
  const [note, setNote] = useState<string | null>(null);

  if (account.pendingEmail) {
    const pending = account.pendingEmail.email;
    const isBusy = resend.isPending || cancel.isPending;
    return (
      <div className="flex animate-fade-in flex-col gap-1">
        <Hint>{t('pending', { pending, email: account.email })}</Hint>
        <p className="flex items-center gap-2 text-caption text-fg-tertiary">
          <TextButton
            className="text-caption"
            disabled={isBusy}
            onClick={() =>
              resend.mutate(undefined, {
                onSuccess: () => {
                  setNote(null);
                  toast(
                    'settings-email',
                    t('ChangeEmail.resentTitle'),
                    t('ChangeEmail.resentBody', { email: pending }),
                  );
                },
                onError: (error) =>
                  setNote(
                    isApiError(error) && error.code === ACCOUNT_ERROR_CODES.resendTooSoon
                      ? t('resendTooSoon')
                      : t('ChangeEmail.failed'),
                  ),
              })
            }
          >
            {t('resend')}
          </TextButton>
          <span aria-hidden>·</span>
          <TextButton
            className="text-caption"
            disabled={isBusy}
            onClick={() =>
              cancel.mutate(undefined, {
                onSuccess: () => {
                  setNote(null);
                  toast(
                    'settings-email',
                    t('ChangeEmail.cancelledTitle'),
                    t('ChangeEmail.cancelledBody', { email: account.email }),
                  );
                },
                onError: () => setNote(t('ChangeEmail.failed')),
              })
            }
          >
            {t('cancelChange')}
          </TextButton>
        </p>
        {note ? (
          <p role="status" className="animate-fade-in text-caption text-danger-fg">
            {note}
          </p>
        ) : null}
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
