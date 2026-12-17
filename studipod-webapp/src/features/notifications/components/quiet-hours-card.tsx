'use client';

import { useTranslations } from 'next-intl';
import { useId, useMemo, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { Switch } from '@/components/ui/switch';
import { TextButton } from '@/features/settings/components/settings-ui';
import { formatClock } from '@/lib/utilities/clock';

import type { QuietHours } from '../api';
import { quietHourOptions } from '../lib/quiet-hours-options';

/** Quiet hours when someone turns them on (shown as "Quiet hours · 10:00 PM to 7:00 AM"). */
export const DEFAULT_QUIET_HOURS: QuietHours = { start: '22:00', end: '07:00' };

type QuietHoursCardProps = {
  quietHours: QuietHours | null;
  onChange: (quietHours: QuietHours | null) => void;
};

/**
 * Quiet hours: push waits until they end (in-app still appears, session reminders still
 * arrive on time). The switch turns them on with 10:00 PM to 7:00 AM; "Edit times" opens two
 * selects in place, every half hour with 12-hour labels (values stay 24-hour "HH:mm").
 */
export function QuietHoursCard({ quietHours, onChange }: QuietHoursCardProps) {
  const t = useTranslations('Notifications.Preferences');
  const [isEditing, setIsEditing] = useState(false);
  const isOn = quietHours !== null;
  const shown = quietHours ?? DEFAULT_QUIET_HOURS;

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:p-5">
      <Switch
        label={
          isOn
            ? `${t('quietTitle')} · ${t('quietSummary', { start: formatClock(shown.start), end: formatClock(shown.end) })}`
            : t('quietTitle')
        }
        description={isOn ? t('quietBody', { end: formatClock(shown.end) }) : t('quietOffBody')}
        checked={isOn}
        onChange={(checked) => {
          setIsEditing(false);
          onChange(checked ? shown : null);
        }}
      />
      {isOn && !isEditing ? (
        <TextButton className="self-start" onClick={() => setIsEditing(true)}>
          {t('editTimes')}
        </TextButton>
      ) : null}
      {isOn && isEditing ? (
        <QuietHoursForm
          initial={shown}
          onCancel={() => setIsEditing(false)}
          onSave={(next) => {
            setIsEditing(false);
            onChange(next);
          }}
        />
      ) : null}
    </section>
  );
}

function QuietHoursForm({
  initial,
  onCancel,
  onSave,
}: {
  initial: QuietHours;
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

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSame || !isComplete) return;
    onSave({ start, end });
  };

  return (
    <form onSubmit={submit} className="flex animate-enter flex-col gap-3" noValidate>
      <div className="grid gap-3 sm:max-w-md sm:grid-cols-2">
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
      <div className="flex gap-2">
        <Button type="submit" size="md" disabled={isSame || !isComplete}>
          {t('saveTimes')}
        </Button>
        <Button type="button" size="md" variant="secondary" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
