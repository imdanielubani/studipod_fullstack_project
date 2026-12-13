'use client';

import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field-message';
import { SelectField } from '@/components/ui/select-field';
import { notify } from '@/components/ui/toast';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { loadOnboardingApi, type CountryCode } from '../api';
import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { CountryPicker } from '../components/location/country-picker';
import { CountryTile } from '../components/location/country-tile';
import {
  DEFAULT_COUNTRIES,
  PHONE_HIDDEN_COUNTRIES,
  createCountryLookup,
} from '../components/location/location-data';
import { TimezoneField } from '../components/location/timezone-field';
import { useExitDraft } from '../hooks/use-exit-draft';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

/** Where the candidate lives: region and timezone belong to the chosen country. */
type Place = { country: CountryCode; regionId: string; timezone: string };

/**
 * 02 Where you are: the one country the candidate lives in (a tile, or "Other country" to
 * search all 195), then the region or state that sets their timezone. A country found
 * through search joins the tiles, chosen.
 */
export function LocationStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Location');
  const tc = useTranslations('Onboarding.Common');
  const { save, goBack, isSaving, hasError } = useSaveStep('location');
  const ids = { country: useId(), countryError: useId(), tiles: useId(), region: useId() };
  const firstTileRef = useRef<HTMLInputElement>(null);
  const regionRef = useRef<HTMLButtonElement | HTMLInputElement | null>(null);

  const saved = progress.answers.location;
  const [country, setCountry] = useState<CountryCode | null>(
    // Nothing is chosen for the candidate; a guess would be wrong for most of the world.
    () => saved?.homeCountry ?? null,
  );
  const [extraTile, setExtraTile] = useState<CountryCode | null>(() =>
    saved && !DEFAULT_COUNTRIES.includes(saved.homeCountry) ? saved.homeCountry : null,
  );
  const [place, setPlace] = useState<Place | null>(() =>
    saved
      ? { country: saved.homeCountry, regionId: saved.regionId, timezone: saved.timezone }
      : null,
  );
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const catalogue = useQuery({
    queryKey: onboardingKeys.catalogue('countries'),
    queryFn: async () => (await loadOnboardingApi()).listCountries(),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const lookup = createCountryLookup(catalogue.data);

  const regions = useQuery({
    queryKey: onboardingKeys.catalogue('regions', country),
    queryFn: async () => (await loadOnboardingApi()).listRegions(country ?? ''),
    enabled: Boolean(country),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const regionId = place && place.country === country ? place.regionId : null;
  const region = regions.data?.regions.find((item) => item.id === regionId) ?? null;
  const timezone =
    region?.timezones.find((zone) => zone.id === place?.timezone)?.id ??
    region?.timezones[0]?.id ??
    null;

  const countryError = showErrors && !country ? t('countryError') : null;
  const regionError = showErrors && country && !region ? t('regionError') : null;

  // Save & exit keeps a complete answer on this step too.
  useExitDraft('location', () =>
    country && region && timezone
      ? { countries: [country], homeCountry: country, regionId: region.id, timezone }
      : null,
  );

  const submit = () => {
    if (!country || !region || !timezone) {
      setShowErrors(true);
      focusWithoutKeyboard((country ? regionRef : firstTileRef).current);
      return;
    }
    save({ countries: [country], homeCountry: country, regionId: region.id, timezone });
  };

  const chooseFromPicker = (picked: CountryCode | null) => {
    setIsPickerOpen(false);
    if (!picked || picked === country) return;
    setCountry(picked);
    if (!DEFAULT_COUNTRIES.includes(picked)) setExtraTile(picked);
    notify.success({
      id: 'location-country-set',
      title: t('countrySet', { country: lookup(picked).name }),
      dismissLabel: tc('close'),
    });
  };

  const tiles = extraTile ? [...DEFAULT_COUNTRIES, extraTile] : DEFAULT_COUNTRIES;

  return (
    <StepFrame
      title={t('title')}
      subtitle={
        <>
          <span className="hidden md:inline">{t('subtitle')}</span>
          <span className="md:hidden">{t('subtitleShort')}</span>
        </>
      }
      primaryLabel={tc('continue')}
      onPrimary={submit}
      isSaving={isSaving}
      hasSaveError={hasError}
      onBack={goBack}
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span id={ids.country} className="text-body-md font-medium text-fg">
            {t('countryLabel')}
          </span>
          <span className="text-caption text-fg-secondary">{tc('required')}</span>
        </div>
        <div
          role="radiogroup"
          aria-labelledby={ids.country}
          aria-describedby={countryError ? ids.countryError : undefined}
          className="grid grid-cols-2 gap-2 md:grid-cols-3"
        >
          {tiles.map((code, index) => (
            <CountryTile
              key={code}
              code={code}
              name={lookup(code).name}
              groupName={ids.tiles}
              checked={country === code}
              onChoose={setCountry}
              isPhoneHidden={PHONE_HIDDEN_COUNTRIES.has(code)}
              isAppended={index >= DEFAULT_COUNTRIES.length}
              inputRef={index === 0 ? firstTileRef : undefined}
            />
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            onClick={() => setIsPickerOpen(true)}
            aria-haspopup="dialog"
            className="h-11 md:h-10"
          >
            <Image
              src="/icons/onboarding/search-16-primary.svg"
              alt=""
              width={16}
              height={16}
              unoptimized
            />
            {t('otherCountry')}
          </Button>
          {country ? null : (
            <span className="text-caption text-fg-secondary">{t('noneChosen')}</span>
          )}
        </div>
        {countryError ? <FieldMessage id={ids.countryError}>{countryError}</FieldMessage> : null}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 md:gap-4">
        <SelectField
          id={ids.region}
          appearance="outline"
          label={regions.data?.kind === 'state' ? t('stateLabel') : t('regionLabel')}
          placeholder={country ? t('regionPlaceholder') : t('regionPlaceholderNoCountry')}
          options={(regions.data?.regions ?? []).map((item) => ({
            value: item.id,
            label: item.name,
            meta: item.timezones[0]?.id,
          }))}
          value={region?.id ?? null}
          onChange={(value) => {
            const chosen = regions.data?.regions.find((item) => item.id === value);
            if (!country || !chosen) return;
            setPlace({
              country,
              regionId: chosen.id,
              timezone: chosen.timezones[0]?.id ?? '',
            });
          }}
          sheetTitle={t('regionSheetTitle')}
          closeLabel={tc('close')}
          search="panel"
          searchPlaceholder={t('regionSearch')}
          disabled={!country}
          error={regionError}
          triggerRef={regionRef}
        />
        <TimezoneField
          region={region}
          value={timezone}
          onChange={(zone) =>
            setPlace((current) => (current ? { ...current, timezone: zone } : current))
          }
        />
      </div>

      <CountryPicker
        open={isPickerOpen}
        countries={catalogue.data}
        selected={country}
        onCancel={() => setIsPickerOpen(false)}
        onDone={chooseFromPicker}
      />
    </StepFrame>
  );
}
