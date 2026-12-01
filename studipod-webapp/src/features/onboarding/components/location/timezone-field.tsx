'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { RadioCard } from '@/components/ui/radio-card';
import { cn } from '@/lib/utilities/cn';

import type { Region } from '../../api';
import { formatGmtOffset, formatZoneTime, useNow } from './zone-time';

type TimezoneFieldProps = {
  region: Region | null;
  value: string | null;
  onChange: (timezone: string) => void;
};

/**
 * Timezone, set from the region: a dashed pending box until a region is chosen, then a
 * read-only "Auto" box with the zone, its GMT offset and the local time (refreshed every
 * minute). Regions with more than one zone (Florida) show a radio card per zone instead.
 * The box crossfades whenever what it shows changes.
 */
export function TimezoneField({ region, value, onChange }: TimezoneFieldProps) {
  const t = useTranslations('Onboarding.Location');
  const labelId = useId();
  const now = useNow();

  const zones = region?.timezones ?? [];
  const isChoice = zones.length > 1;

  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2">
      <span id={labelId} className="text-body-md font-medium text-fg">
        {t('timezoneLabel')}
      </span>

      {!region || !value ? (
        <PendingBox text={t('timezonePending')} />
      ) : isChoice ? (
        <div key={region.id} className="flex animate-fade-in flex-col gap-2">
          {zones.map((zone) => (
            <RadioCard
              key={zone.id}
              name={`${labelId}-zone`}
              value={zone.id}
              checked={zone.id === value}
              onChange={onChange}
              size="sm"
              radioSide="start"
              title={zone.name}
              description={t('timezoneOption', {
                zone: zone.id,
                time: formatZoneTime(zone.id, now),
              })}
            />
          ))}
          <p className="text-caption text-fg-secondary">
            <span className="hidden md:inline">
              {t('timezoneChoiceHelper', { region: region.name, count: zones.length })}
            </span>
            <span className="md:hidden">
              {t('timezoneChoiceHelperShort', { region: region.name, count: zones.length })}
            </span>
          </p>
        </div>
      ) : (
        <div key={value} className="flex animate-fade-in flex-col gap-2">
          <div
            aria-live="polite"
            className="flex h-12 items-center gap-2 rounded-md border border-line bg-canvas px-4 md:h-11"
          >
            <Image
              src="/icons/onboarding/clock-18-brand.svg"
              alt=""
              width={18}
              height={18}
              unoptimized
              className="size-[18px] shrink-0"
            />
            <span className="min-w-0 flex-1 truncate text-body-md text-fg">
              {t('timezoneValue', { zone: value, offset: formatGmtOffset(value, now) })}
            </span>
            <span className="flex h-5 shrink-0 items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 text-caption font-medium text-success-fg">
              <Image
                src="/icons/onboarding/check-12-success.svg"
                alt=""
                width={12}
                height={12}
                unoptimized
                className="size-3"
              />
              {t('auto')}
            </span>
          </div>
          <p className="text-caption text-fg-secondary">
            <span className="hidden md:inline">
              {t('timezoneHelper', { region: region.name, time: formatZoneTime(value, now) })}
            </span>
            <span className="md:hidden">
              {t('timezoneHelperShort', { region: region.name, time: formatZoneTime(value, now) })}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

function PendingBox({ text }: { text: string }) {
  return (
    <div
      className={cn(
        'flex h-12 animate-fade-in items-center gap-2 rounded-md border border-dashed border-line-strong bg-canvas px-4 md:h-11',
      )}
    >
      <Image
        src="/icons/onboarding/clock-24-default.svg"
        alt=""
        width={18}
        height={18}
        unoptimized
        className="size-[18px] shrink-0"
      />
      <span className="min-w-0 flex-1 truncate text-body-md text-fg-tertiary">{text}</span>
    </div>
  );
}
