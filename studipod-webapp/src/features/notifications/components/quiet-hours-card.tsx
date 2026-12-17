'use client';

import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { PopupForm, Popup } from '@/features/settings/components/dialogs/popup';
import { TextButton } from '@/features/settings/components/settings-ui';
import { findCountry, findRegion } from '@/features/settings/lib/sample-settings';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { formatClock } from '@/lib/utilities/clock';

import type { QuietHours } from '../api';
import { quietHourOptions } from '../lib/quiet-hours-options';

/** Quiet hours when someone turns them on (shown as "Quiet hours · 22:00 to 07:00"). */
export const DEFAULT_QUIET_HOURS: QuietHours = { start: '22:00', end: '07:00' };

type QuietHoursCardProps = {
  quietHours: QuietHours | null;
  onChange: (quietHours: QuietHours | null) => void;
};

/** The time zone quiet hours follow: the one for the region in Location & timezone. */
function useQuietTimezone() {
  const location = useSettingsStore((state) => state.location);
  return findRegion(findCountry(location.countryCode), location.regionId).timezone;
}

/**
 * Quiet hours (design card): push waits until they end, in-app still appears and session
 * reminders still arrive on time. The switch turns them on with 22:00 to 07:00; "Edit times"
 * opens a popup with From, To and the time zone. Times follow the 12 or 24-hour choice.
 */
export function QuietHoursCard({ quietHours, onChange }: QuietHoursCardProps) {
  const t = useTranslations('Notifications.Preferences');
  const timezone = useQuietTimezone();
  const [isEditing, setIsEditing] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const switchId = useId();
  const bodyId = useId();
  const isOn = quietHours !== null;
  const shown = quietHours ?? DEFAULT_QUIET_HOURS;
  const times = { start: formatClock(shown.start), end: formatClock(shown.end) };

  return (
    <section className="flex animate-enter items-start gap-3 rounded-2xl border border-line bg-surface p-4 md:items-center md:gap-4 md:px-5">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor={switchId} className="cursor-pointer text-body-md font-medium text-fg">
          {t('quietTitle')}
          {isOn ? <span className="max-md:hidden"> · {t('quietSummary', times)}</span> : null}
        </label>
        <p id={bodyId} className="text-body-sm text-fg-secondary">
          <span className="md:hidden">
            {isOn ? t('quietPhoneSummary', times) : t('quietOffBody')}
          </span>
          <span className="max-md:hidden">
            {isOn ? t('quietBody', { end: times.end, timezone }) : t('quietOffBody')}
          </span>
        </p>
        {isOn ? (
          <TextButton
            className="self-start md:hidden"
            onClick={() => {
              setOpenCount((count) => count + 1);
              setIsEditing(true);
            }}
          >
            {t('editTimes')}
          </TextButton>
        ) : null}
      </div>
      {isOn ? (
        <TextButton
          className="text-body-md max-md:hidden"
          onClick={() => {
            setOpenCount((count) => count + 1);
            setIsEditing(true);
          }}
        >
          {t('editTimes')}
        </TextButton>
      ) : null}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-describedby={bodyId}
        onClick={() => onChange(isOn ? null : shown)}
        className="grid h-11 w-12 shrink-0 cursor-pointer place-items-center rounded-full focus-visible:shadow-focus focus-visible:outline-none"
      >
        <span
          aria-hidden
          className={`relative h-6 w-10 rounded-full transition-colors duration-160 ease-out ${isOn ? 'bg-action-primary' : 'bg-line-strong'}`}
        >
          <span
            className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-elevation-xs transition-transform duration-160 ease-out motion-reduce:transition-none ${isOn ? 'translate-x-4' : ''}`}
          />
        </span>
      </button>
      <Popup
        open={isEditing}
        title={t('quietTitle')}
        description={t('quietPopupBody')}
        onDismiss={() => setIsEditing(false)}
      >
        <QuietHoursForm
          key={openCount}
          initial={shown}
          timezone={timezone}
          onCancel={() => setIsEditing(false)}
          onSave={(next) => {
            setIsEditing(false);
            onChange(next);
          }}
        />
      </Popup>
    </section>
  );
}

function QuietHoursForm({
  initial,
  timezone,
  onCancel,
  onSave,
}: {
  initial: QuietHours;
  timezone: string;
  onCancel: () => void;
  onSave: (quietHours: QuietHours) => void;
}) {
  const t = useTranslations('Notifications.Preferences');
  const id = useId();
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const isSame = start === end;
  const isComplete = Boolean(start && end);
  // Saved times off the half hour stay choosable, so opening and saving never changes them.
  const options = useMemo(
    () => quietHourOptions([initial.start, initial.end]),
    [initial.start, initial.end],
  );

  return (
    <PopupForm
      onSubmit={() => {
        if (isSame || !isComplete) return;
        onSave({ start, end });
      }}
      cancelLabel={t('cancel')}
      submitLabel={t('saveTimes')}
      isSubmitting={false}
      isSubmitDisabled={isSame || !isComplete}
      onCancel={onCancel}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          id={`${id}-start`}
          label={t('quietStart')}
          placeholder={t('quietPlaceholder')}
          sheetTitle={t('quietStart')}
          closeLabel={t('quietClose')}
          appearance="outline"
          options={options}
          value={start}
          onChange={setStart}
        />
        <SelectField
          id={`${id}-end`}
          label={t('quietEnd')}
          placeholder={t('quietPlaceholder')}
          sheetTitle={t('quietEnd')}
          closeLabel={t('quietClose')}
          appearance="outline"
          options={options}
          value={end}
          onChange={setEnd}
          isInvalid={isSame}
          error={isSame ? <span role="alert">{t('sameTimes')}</span> : undefined}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <p id={`${id}-zone`} className="text-body-sm font-medium text-fg">
          {t('quietTimezone')}
        </p>
        <p
          aria-labelledby={`${id}-zone`}
          className="flex h-11 items-center rounded-lg border border-line bg-canvas px-3 text-body-md text-fg-secondary"
        >
          {t('quietTimezoneValue', { timezone })}
        </p>
      </div>
    </PopupForm>
  );
}
