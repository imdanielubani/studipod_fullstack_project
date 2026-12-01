'use client';

import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field-message';
import { RadioCard } from '@/components/ui/radio-card';
import { SelectField } from '@/components/ui/select-field';
import { notify } from '@/components/ui/toast';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { loadOnboardingApi, type CountryCode } from '../api';
import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { CountryPicker } from '../components/location/country-picker';
import { CountryTile } from '../components/location/country-tile';
import {
  DEFAULT_COUNTRIES,
  PHONE_HIDDEN_COUNTRIES,
  PRESELECTED_COUNTRY,
  createCountryLookup,
  toggleCode,
} from '../components/location/location-data';
import { TimezoneField } from '../components/location/timezone-field';
import { onboardingKeys, useSaveStep } from '../hooks/use-onboarding';

/** Where the candidate lives: region and timezone belong to one home country. */
type Place = { country: CountryCode; regionId: string; timezone: string };

const listFormat = new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' });

/**
 * 02 Where you are: every country the candidate works, studies or sits exams in, which one
 * they live in, and the region that sets their timezone.
 */
export function LocationStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.Location');
  const tc = useTranslations('Onboarding.Common');
  const { save, goBack, isSaving, hasError } = useSaveStep('location');
  const isWide = useMediaQuery(TABLET_UP);
  const ids = { countries: useId(), countriesError: useId(), home: useId(), region: useId() };
  const firstTileRef = useRef<HTMLInputElement>(null);
  const regionRef = useRef<HTMLButtonElement | HTMLInputElement | null>(null);

  const saved = progress.answers.location;
  const [countries, setCountries] = useState<CountryCode[]>(() =>
    saved ? [...saved.countries] : [PRESELECTED_COUNTRY],
  );
  const [appended, setAppended] = useState<CountryCode[]>(() =>
    (saved?.countries ?? []).filter((code) => !DEFAULT_COUNTRIES.includes(code)),
  );
  const [homeChoice, setHomeChoice] = useState<CountryCode | null>(saved?.homeCountry ?? null);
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

  // Region and timezone follow the home country: the first chosen unless another is picked.
  const homeCountry =
    homeChoice && countries.includes(homeChoice) ? homeChoice : (countries[0] ?? null);
  const regions = useQuery({
    queryKey: onboardingKeys.catalogue('regions', homeCountry),
    queryFn: async () => (await loadOnboardingApi()).listRegions(homeCountry ?? ''),
    enabled: Boolean(homeCountry),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const regionId = place && place.country === homeCountry ? place.regionId : null;
  const region = regions.data?.regions.find((item) => item.id === regionId) ?? null;
  const timezone =
    region?.timezones.find((zone) => zone.id === place?.timezone)?.id ??
    region?.timezones[0]?.id ??
    null;

  const countriesError = showErrors && countries.length === 0 ? t('countriesError') : null;
  const regionError = showErrors && homeCountry && !region ? t('regionError') : null;

  const submit = () => {
    if (!homeCountry || !region || !timezone) {
      setShowErrors(true);
      (homeCountry ? regionRef : firstTileRef).current?.focus();
      return;
    }
    save({ countries, homeCountry, regionId: region.id, timezone });
  };

  const addFromPicker = (staged: CountryCode[]) => {
    setIsPickerOpen(false);
    const added = staged.filter((code) => !countries.includes(code));
    setCountries(staged);
    setAppended((current) => [
      ...current,
      ...added.filter((code) => !DEFAULT_COUNTRIES.includes(code) && !current.includes(code)),
    ]);
    if (added.length === 0) return;
    const names = listFormat.format(added.map((code) => lookup(code).name));
    notify.success({
      id: 'location-countries-added',
      title:
        added.length === 1
          ? t('addedTitle', { country: names })
          : t('addedManyTitle', { count: added.length }),
      description: isWide
        ? t('addedBody', { country: names })
        : t('addedBodyShort', { country: names }),
      dismissLabel: tc('close'),
    });
  };

  const tiles = [...DEFAULT_COUNTRIES, ...appended];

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
      <div role="group" aria-labelledby={ids.countries} className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span id={ids.countries} className="text-body-md font-medium text-fg">
            {t('countriesLabel')}
          </span>
          <span className="text-caption text-fg-secondary">{t('countriesHint')}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {tiles.map((code, index) => (
            <CountryTile
              key={code}
              code={code}
              name={lookup(code).name}
              checked={countries.includes(code)}
              onToggle={(value) => setCountries((current) => toggleCode(current, value))}
              isPhoneHidden={PHONE_HIDDEN_COUNTRIES.has(code)}
              isAppended={index >= DEFAULT_COUNTRIES.length}
              describedBy={countriesError ? ids.countriesError : undefined}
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
            {t('selectCountries')}
          </Button>
          <span aria-live="polite" className="text-caption text-fg-secondary">
            {t('selectedCount', { count: countries.length })}
          </span>
        </div>
        {countries.length >= 2 ? (
          <p className="hidden animate-fade-in text-caption text-fg-secondary md:block">
            {t('examsFrom', {
              countries: listFormat.format(countries.map((code) => lookup(code).shortName)),
            })}
          </p>
        ) : null}
        {countriesError ? (
          <FieldMessage id={ids.countriesError}>{countriesError}</FieldMessage>
        ) : null}
      </div>

      {countries.length >= 2 && homeCountry ? (
        <fieldset aria-describedby={ids.home} className="flex animate-enter flex-col gap-2">
          <legend className="mb-2 text-body-md font-medium text-fg">{t('homeLabel')}</legend>
          <div className={cn('grid grid-cols-2 gap-2', countries.length >= 3 && 'md:grid-cols-3')}>
            {countries.map((code) => (
              <RadioCard
                key={code}
                name="home-country"
                value={code}
                checked={code === homeCountry}
                onChange={setHomeChoice}
                size="sm"
                radioSide="start"
                className="h-11 animate-enter gap-2 rounded-lg py-0"
                title={
                  <>
                    <span className="hidden md:inline">{lookup(code).name}</span>
                    <span className="md:hidden">{lookup(code).shortName}</span>
                  </>
                }
              />
            ))}
          </div>
          <p id={ids.home} className="hidden text-caption text-fg-secondary md:block">
            {t('homeHelper')}
          </p>
        </fieldset>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 md:gap-4">
        <SelectField
          id={ids.region}
          appearance="outline"
          label={regions.data?.kind === 'state' ? t('stateLabel') : t('regionLabel')}
          placeholder={homeCountry ? t('regionPlaceholder') : t('regionPlaceholderNoCountry')}
          options={(regions.data?.regions ?? []).map((item) => ({
            value: item.id,
            label: item.name,
            meta: item.timezones[0]?.id,
          }))}
          value={region?.id ?? null}
          onChange={(value) => {
            const chosen = regions.data?.regions.find((item) => item.id === value);
            if (!homeCountry || !chosen) return;
            setPlace({
              country: homeCountry,
              regionId: chosen.id,
              timezone: chosen.timezones[0]?.id ?? '',
            });
          }}
          sheetTitle={t('regionSheetTitle')}
          closeLabel={tc('close')}
          search="panel"
          searchPlaceholder={t('regionSearch')}
          disabled={!homeCountry}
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
        selected={countries}
        onCancel={() => setIsPickerOpen(false)}
        onDone={addFromPicker}
      />
    </StepFrame>
  );
}
