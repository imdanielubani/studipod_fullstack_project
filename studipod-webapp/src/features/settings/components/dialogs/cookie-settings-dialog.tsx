'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Switch } from '@/components/ui/switch';

import { useSettingsStore } from '../../lib/settings-store';
import { useSampleRequest } from '../settings-ui';
import { Popup, PopupForm } from './popup';

type CookieSettingsDialogProps = { open: boolean; onCancel: () => void; onSaved: () => void };

/**
 * Cookie settings (design "cookie settings (popup)"): Essential is always on; Analytics
 * (off until chosen) and Preferences can be switched. Saved together with Save choices.
 */
export function CookieSettingsDialog({ open, onCancel, onSaved }: CookieSettingsDialogProps) {
  const t = useTranslations('Settings.Terms.Cookies');
  const tc = useTranslations('Settings.Common');
  const saved = useSettingsStore((state) => state.cookies);
  const update = useSettingsStore((state) => state.update);
  const { isBusy, run } = useSampleRequest();
  const [draft, setDraft] = useState(saved);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setDraft(saved);
  }

  return (
    <Popup
      open={open}
      title={t('title')}
      description={t('body')}
      onDismiss={isBusy ? undefined : onCancel}
    >
      <PopupForm
        onSubmit={() =>
          run(() => {
            update('cookies', draft);
            onSaved();
          })
        }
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
