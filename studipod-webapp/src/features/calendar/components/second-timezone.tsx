'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { LongSelectField } from '@/components/ui/long-select-field';
import type { SelectOption } from '@/components/ui/select-field';
import { Switch } from '@/components/ui/switch';
import { notify } from '@/components/ui/toast';
import { gmtOffset } from '@/features/onboarding/components/exam-days/exam-days-utils';

import { knownTimeZones, middayOf, zoneCity } from '../lib/calendar-timezones';
import { today } from '../lib/calendar-clock';
import type { CalendarTimezones } from '../lib/use-calendar-timezones';

const NONE = 'none';

/**
 * Every zone as "New York" with its offset on the right, by city. The saved zone is always
 * there, even if this browser spells it differently or doesn't list it.
 */
function zoneOptions(saved: string | null): SelectOption[] {
  const at = middayOf(today());
  const names = knownTimeZones();
  const all = saved && !names.includes(saved) ? [...names, saved] : names;
  return all
    .map((name) => ({ value: name, label: zoneCity(name), meta: gmtOffset(name, at) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * The second timezone. With the API: a searchable list of every zone, saved to the account
 * (None hides it). The built-in sample: the design's New York switch, kept for this visit.
 */
export function SecondTimezoneControl({
  zones,
  labelClassName,
}: {
  zones: CalendarTimezones;
  /** The sample switch's label style (the side card's is smaller than the sync page's). */
  labelClassName?: string;
}) {
  const t = useTranslations('Calendar.timezone');
  if (!zones.isLive) {
    const label = zones.isShowingSecond
      ? t('showing', { city: zones.second?.city ?? '', offset: zones.second?.offset ?? '' })
      : t('show');
    return (
      <Switch
        label={labelClassName ? <span className={labelClassName}>{label}</span> : label}
        checked={zones.isShowingSecond}
        onChange={zones.setShowSecond}
      />
    );
  }
  return <SecondTimezoneField zones={zones} />;
}

function SecondTimezoneField({ zones }: { zones: CalendarTimezones }) {
  const t = useTranslations('Calendar.timezone');
  const tToast = useTranslations('Calendar.toasts');
  const saved = zones.second?.name ?? null;
  const options = useMemo(() => zoneOptions(saved), [saved]);
  const pinned = useMemo<SelectOption[]>(() => [{ value: NONE, label: t('none') }], [t]);
  const value = saved ?? NONE;

  const choose = async (next: string) => {
    if (next === value) return;
    const isSaved = await zones.chooseSecond(next === NONE ? null : next);
    if (!isSaved) {
      notify.error({
        title: t('saveFailedTitle'),
        description: t('saveFailedBody'),
        dismissLabel: tToast('dismiss'),
      });
    }
  };

  return (
    <LongSelectField
      label={t('secondLabel')}
      placeholder={t('none')}
      sheetTitle={t('sheetTitle')}
      closeLabel={t('close')}
      searchFrom={0}
      searchPlaceholder={t('search')}
      moreLabel={(count) => t('more', { count })}
      renderNoResults={(query) => (
        <p className="px-3 py-4 text-body-sm text-fg-secondary">{t('noResults', { query })}</p>
      )}
      pinned={pinned}
      options={options}
      value={value}
      onChange={(next) => void choose(next)}
    />
  );
}
