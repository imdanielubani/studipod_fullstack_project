'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';

import {
  COUNTRIES,
  clockIn,
  findCountry,
  findRegion,
  gmtOffset,
  hasDaylightSaving,
  timezonesOf,
  type SettingsPreview,
} from '../../lib/sample-settings';
import { isLiveProfile } from '../../hooks/use-own-profile';
import { useSettingsStore } from '../../lib/settings-store';
import {
  FormActions,
  Hint,
  Note,
  Pill,
  SaveErrorBanner,
  SettingsCard,
  useSaveFlow,
} from '../settings-ui';
import { LiveLocationSettings } from './location-settings-live';

/**
 * Location & timezone (design "Settings — location & timezone"): country, then state or
 * region. The timezone follows the region and can't be picked by hand (a region with
 * several, like Florida, offers its own). With an API the place is the candidate's onboarding
 * location answer (`LiveLocationSettings`); the built-in sample keeps an example in memory.
 */
export function LocationSettings({ preview }: { preview: SettingsPreview }) {
  return isLiveProfile() ? <LiveLocationSettings /> : <SampleLocationSettings preview={preview} />;
}

/** The built-in sample (no API): the design's country list, kept for this visit. */
function SampleLocationSettings({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Location');
  const tc = useTranslations('Settings.Common');
  const titleId = useId();
  const saved = useSettingsStore((state) => state.location);
  const update = useSettingsStore((state) => state.update);
  const [draft, setDraft] = useState(saved);
  const { isSaving, isError, save } = useSaveFlow({
    shouldFailFirst: preview === 'error',
    onSaved: () => update('location', draft),
  });

  const now = new Date();
  const country = findCountry(draft.countryCode);
  const region = findRegion(country, draft.regionId);
  const offset = gmtOffset(region.timezone, now);
  const isPristine = draft.countryCode === saved.countryCode && draft.regionId === saved.regionId;

  const countryOptions = COUNTRIES.map((entry) => {
    const zones = timezonesOf(entry);
    return {
      value: entry.code,
      label: entry.name,
      meta: zones.length > 1 ? t('timezones', { count: zones.length }) : gmtOffset(zones[0]!, now),
    };
  });
  const regionOptions = country.regions.map((entry) => ({
    value: entry.id,
    label: entry.name,
    meta: gmtOffset(entry.timezone, now),
  }));
  const hintValues = {
    region: region.name,
    time: clockIn(region.timezone, now),
    country: country.name,
  };

  return (
    <div className="flex flex-col gap-4">
      {isError ? <SaveErrorBanner onRetry={save} isRetrying={isSaving} /> : null}
      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId} isPlainOnPhone>
        <form
          noValidate
          aria-labelledby={titleId}
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            save();
          }}
          className="flex flex-col gap-4 md:gap-5"
        >
          <div className="flex flex-col gap-4 @md:flex-row">
            <SelectField
              appearance="outline"
              label={t('country')}
              placeholder={t('country')}
              sheetTitle={t('country')}
              closeLabel={tc('close')}
              search="panel"
              searchPlaceholder={t('countrySearch')}
              renderNoResults={(query) => (
                <p className="px-3 py-2 text-body-sm text-fg-secondary">
                  {t('noCountries', { query })}
                </p>
              )}
              options={countryOptions}
              value={draft.countryCode}
              onChange={(countryCode) =>
                setDraft({ countryCode, regionId: findCountry(countryCode).regions[0]!.id })
              }
              className="@md:flex-1"
            />
            <SelectField
              appearance="outline"
              label={t('region')}
              placeholder={t('region')}
              sheetTitle={t('region')}
              closeLabel={tc('close')}
              search="panel"
              searchPlaceholder={t('regionSearch')}
              renderNoResults={(query) => (
                <p className="px-3 py-2 text-body-sm text-fg-secondary">
                  {t('noRegions', { query })}
                </p>
              )}
              options={regionOptions}
              value={region.id}
              onChange={(regionId) => setDraft((current) => ({ ...current, regionId }))}
              className="@md:flex-1"
            />
          </div>

          <TextField
            appearance="outline"
            label={t('timezone')}
            value={t('timezoneValue', { zone: region.timezone, offset })}
            readOnly
            disabled
            trailing={<Pill tone="brand">{t('auto')}</Pill>}
            footer={
              <div aria-live="polite">
                <Hint>
                  {hasDaylightSaving(region.timezone, now.getFullYear())
                    ? t('timezoneHintDst', hintValues)
                    : t('timezoneHintNoDst', hintValues)}
                </Hint>
              </div>
            }
          />

          <Note tone="info" icon="info">
            {t('note')}
          </Note>

          <FormActions
            isSaving={isSaving}
            isPristine={isPristine}
            onCancel={() => setDraft(saved)}
          />
        </form>
      </SettingsCard>
    </div>
  );
}
