'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { loadOnboardingApi, type OnboardingProgress, type Region } from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';

import { useOwnProgress, useSaveAnswers } from '../../hooks/use-own-profile';
import { locationAnswerOf, placeOf, type PlaceDraft } from '../../lib/profile-answers';
import { clockIn, gmtOffset, hasDaylightSaving } from '../../lib/sample-settings';
import {
  FormActions,
  Hint,
  Note,
  Pill,
  SaveErrorBanner,
  SettingsCard,
  SettingsSkeleton,
  useSettingsToast,
} from '../settings-ui';
import { LoadFailed } from './load-failed';

const FOREVER = Number.POSITIVE_INFINITY;

/**
 * The region and timezone the form shows: the chosen ones, or the only region of a country
 * that has one, and the region's first zone until another is picked.
 */
export function resolvePlace(draft: PlaceDraft, regions: readonly Region[] | undefined) {
  const region =
    regions?.find((item) => item.id === draft.regionId) ??
    (regions?.length === 1 ? regions[0] : undefined) ??
    null;
  const zones = region?.timezones ?? [];
  const timezone = zones.find((zone) => zone.id === draft.timezone)?.id ?? zones[0]?.id ?? null;
  return { region, timezone };
}

/**
 * Settings › Location with an API: the candidate's onboarding location answer (`GET
 * /onboarding`), saved with `PUT /onboarding/steps/location` under the same rules as
 * onboarding (a country from the catalogue, one of its regions, one of the region's zones).
 * A saved change shows at once and goes back if it can't be saved; Find partners, Home and
 * Sessions load again, since times and distances follow the timezone.
 */
export function LiveLocationSettings() {
  const progress = useOwnProgress();
  const countries = useQuery({
    queryKey: onboardingKeys.catalogue('countries'),
    queryFn: async () => (await loadOnboardingApi()).listCountries(),
    staleTime: FOREVER,
  });
  if (progress.isError || countries.isError) {
    return (
      <LoadFailed
        onRetry={() => {
          if (progress.isError) void progress.refetch();
          if (countries.isError) void countries.refetch();
        }}
      />
    );
  }
  if (!progress.data || !countries.data) return <SettingsSkeleton />;
  return <LocationForm progress={progress.data} countries={countries.data} />;
}

function LocationForm({
  progress,
  countries,
}: {
  progress: OnboardingProgress;
  countries: readonly { code: string; name: string }[];
}) {
  const t = useTranslations('Settings.Location');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const titleId = useId();
  const queryClient = useQueryClient();
  const saveAnswers = useSaveAnswers('location');
  const saved = placeOf(progress);
  const [draft, setDraft] = useState<PlaceDraft>(saved);
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isError, setIsError] = useState(false);

  const regions = useQuery({
    queryKey: onboardingKeys.catalogue('regions', draft.country),
    queryFn: async () => (await loadOnboardingApi()).listRegions(draft.country ?? ''),
    enabled: Boolean(draft.country),
    staleTime: FOREVER,
  });
  const { region, timezone } = resolvePlace(draft, regions.data?.regions);
  const place: PlaceDraft = { country: draft.country, regionId: region?.id ?? null, timezone };
  const isPristine =
    place.country === saved.country &&
    place.regionId === saved.regionId &&
    place.timezone === saved.timezone;
  const regionError = hasTriedSave && draft.country && !region ? t('regionRequired') : null;
  const countryError = hasTriedSave && !draft.country ? t('countryRequired') : null;

  const now = new Date();
  const zones = region?.timezones ?? [];
  const countryName = countries.find((entry) => entry.code === draft.country)?.name ?? '';
  const hintValues = timezone
    ? { region: region?.name ?? '', time: clockIn(timezone, now), country: countryName }
    : null;

  const save = async () => {
    const answer = locationAnswerOf(place, progress.answers.location);
    if (!answer) return;
    const before = queryClient.getQueryData<OnboardingProgress>(onboardingKeys.progress);
    setIsSaving(true);
    // The new place shows at once everywhere that reads it; it goes back if not saved.
    if (before) {
      queryClient.setQueryData<OnboardingProgress>(onboardingKeys.progress, {
        ...before,
        answers: { ...before.answers, location: answer },
      });
    }
    try {
      await saveAnswers([{ step: 'location', answer }]);
      setIsError(false);
      setHasTriedSave(false);
      setDraft(place);
      toast('settings-saved', tc('savedTitle'), tc('savedBody'));
    } catch {
      if (before) queryClient.setQueryData(onboardingKeys.progress, before);
      setIsError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    setHasTriedSave(true);
    if (!place.country || !place.regionId || !place.timezone) return;
    if (isPristine) {
      toast('settings-saved', tc('savedTitle'), tc('savedBody'));
      return;
    }
    void save();
  };

  return (
    <div className="flex flex-col gap-4">
      {isError ? (
        <SaveErrorBanner onRetry={() => submit()} isRetrying={isSaving} reference={null} />
      ) : null}
      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId} isPlainOnPhone>
        <form
          noValidate
          aria-labelledby={titleId}
          onSubmit={submit}
          className="flex flex-col gap-4 md:gap-5"
        >
          <div className="flex flex-col gap-4 @md:flex-row">
            <SelectField
              appearance="outline"
              label={t('country')}
              placeholder={t('countryPlaceholder')}
              sheetTitle={t('country')}
              closeLabel={tc('close')}
              search="panel"
              searchPlaceholder={t('countrySearch')}
              renderNoResults={(query) => (
                <p className="px-3 py-2 text-body-sm text-fg-secondary">
                  {t('noCountries', { query })}
                </p>
              )}
              options={countries.map((entry) => ({ value: entry.code, label: entry.name }))}
              value={draft.country}
              onChange={(country) => {
                if (country === draft.country) return;
                setDraft({ country, regionId: null, timezone: null });
              }}
              error={countryError}
              className="@md:flex-1"
            />
            <SelectField
              appearance="outline"
              label={regions.data?.kind === 'state' ? t('state') : t('region')}
              placeholder={regions.isPending ? t('regionLoading') : t('regionPlaceholder')}
              sheetTitle={t('region')}
              closeLabel={tc('close')}
              search="panel"
              searchPlaceholder={t('regionSearch')}
              renderNoResults={(query) => (
                <p className="px-3 py-2 text-body-sm text-fg-secondary">
                  {t('noRegions', { query })}
                </p>
              )}
              options={(regions.data?.regions ?? []).map((entry) => ({
                value: entry.id,
                label: entry.name,
                meta: entry.timezones[0] ? gmtOffset(entry.timezones[0].id, now) : undefined,
              }))}
              value={region?.id ?? null}
              onChange={(regionId) =>
                setDraft((current) => ({ ...current, regionId, timezone: null }))
              }
              disabled={!draft.country || !regions.data}
              error={regionError}
              className="@md:flex-1"
            />
          </div>

          {zones.length > 1 ? (
            <SelectField
              appearance="outline"
              label={t('timezone')}
              placeholder={t('timezone')}
              sheetTitle={t('timezone')}
              closeLabel={tc('close')}
              options={zones.map((zone) => ({
                value: zone.id,
                label: zone.name,
                meta: gmtOffset(zone.id, now),
              }))}
              value={timezone}
              onChange={(zone) => setDraft((current) => ({ ...current, timezone: zone }))}
            />
          ) : (
            <TextField
              appearance="outline"
              label={t('timezone')}
              value={
                timezone
                  ? t('timezoneValue', { zone: timezone, offset: gmtOffset(timezone, now) })
                  : ''
              }
              placeholder={t('timezonePending')}
              readOnly
              disabled
              trailing={timezone ? <Pill tone="brand">{t('auto')}</Pill> : undefined}
            />
          )}
          <div aria-live="polite" className="-mt-2 md:-mt-3">
            {timezone && hintValues ? (
              <Hint className="animate-fade-in">
                {hasDaylightSaving(timezone, now.getFullYear())
                  ? t('timezoneHintDst', hintValues)
                  : t('timezoneHintNoDst', hintValues)}
              </Hint>
            ) : null}
          </div>

          <Note tone="info" icon="info">
            {t('note')}
          </Note>

          <FormActions
            isSaving={isSaving}
            isPristine={isPristine}
            onCancel={() => {
              setDraft(saved);
              setHasTriedSave(false);
              setIsError(false);
            }}
          />
        </form>
      </SettingsCard>
    </div>
  );
}
