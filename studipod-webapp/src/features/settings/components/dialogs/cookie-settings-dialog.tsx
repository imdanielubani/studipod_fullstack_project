'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Switch } from '@/components/ui/switch';
import { notify } from '@/components/ui/toast';

import type { ConsentSource } from '../../api/account';
import { useSaveCookieChoices } from '../../hooks/use-cookie-choices';
import { useSettingsStore } from '../../lib/settings-store';
import { Popup, PopupForm } from './popup';

type CookieSettingsDialogProps = {
  open: boolean;
  onCancel: () => void;
  onSaved: () => void;
  /** Where it was opened from, for the account's consent history. */
  source?: ConsentSource;
};

/**
 * Cookie settings (design "cookie settings (popup)"): Essential is always on; Analytics
 * (off until chosen) and Preferences can be switched. Saved together with Save choices: to
 * the account when signed in (it stays open, with a note, if that fails), otherwise in this
 * browser.
 */
export function CookieSettingsDialog({
  open,
  onCancel,
  onSaved,
  source = 'settings',
}: CookieSettingsDialogProps) {
  const t = useTranslations('Settings.Terms.Cookies');
  const tc = useTranslations('Settings.Common');
  const saved = useSettingsStore((state) => state.cookies);
  const save = useSaveCookieChoices();
  const [isBusy, setIsBusy] = useState(false);
  const [draft, setDraft] = useState(saved);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setDraft(saved);
  }

  const submit = async () => {
    setIsBusy(true);
    const isSaved = await save(draft, source);
    setIsBusy(false);
    if (isSaved) {
      onSaved();
      return;
    }
    notify.error({
      id: 'settings-cookies',
      title: t('failedTitle'),
      description: t('failedBody'),
      dismissLabel: tc('dismiss'),
    });
  };

  return (
    <Popup
      open={open}
      title={t('title')}
      description={t('body')}
      onDismiss={isBusy ? undefined : onCancel}
    >
      <PopupForm
        onSubmit={() => void submit()}
        onCancel={onCancel}
        cancelLabel={tc('cancel')}
        submitLabel={t('submit')}
        submittingLabel={tc('saving')}
        isSubmitting={isBusy}
      >
        <div className="flex flex-col divide-y divide-line rounded-xl border border-line px-4 [&>*]:py-3">
          <Switch
            label={t('essential')}
            description={t('essentialHint')}
            checked
            disabled
            onChange={() => undefined}
          />
          <Switch
            label={t('analytics')}
            description={t('analyticsHint')}
            checked={draft.analytics}
            onChange={(analytics) => setDraft((current) => ({ ...current, analytics }))}
            disabled={isBusy}
          />
          <Switch
            label={t('preferences')}
            description={t('preferencesHint')}
            checked={draft.preferences}
            onChange={(preferences) => setDraft((current) => ({ ...current, preferences }))}
            disabled={isBusy}
          />
        </div>
      </PopupForm>
    </Popup>
  );
}
