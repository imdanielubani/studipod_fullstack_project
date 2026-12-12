'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { TextButton } from '@/features/settings/components/settings-ui';

import type { QuietHours } from '../api';

/** Quiet hours when someone turns them on (design "Quiet hours · 22:00 to 07:00"). */
export const DEFAULT_QUIET_HOURS: QuietHours = { start: '22:00', end: '07:00' };

type QuietHoursCardProps = {
  quietHours: QuietHours | null;
  onChange: (quietHours: QuietHours | null) => void;
};

/**
 * Quiet hours: push waits until they end (in-app still appears, session reminders still
 * arrive on time). The switch turns them on with 22:00 to 07:00; "Edit times" opens two time
 * fields in place.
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
            ? `${t('quietTitle')} · ${t('quietSummary', { start: shown.start, end: shown.end })}`
            : t('quietTitle')
        }
        description={isOn ? t('quietBody', { end: shown.end }) : t('quietOffBody')}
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

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSame || !isComplete) return;
    onSave({ start, end });
  };

  const field =
    'h-10 rounded-md border border-line-strong bg-surface px-3 text-body-md text-fg focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none';

  return (
    <form onSubmit={submit} className="flex animate-enter flex-col gap-3" noValidate>
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={`${id}-start`} className="flex flex-col gap-1 text-body-sm text-fg">
          {t('quietStart')}
          <input
            id={`${id}-start`}
            type="time"
            value={start}
            onChange={(event) => setStart(event.target.value)}
            required
            className={field}
          />
        </label>
        <label htmlFor={`${id}-end`} className="flex flex-col gap-1 text-body-sm text-fg">
          {t('quietEnd')}
          <input
            id={`${id}-end`}
            type="time"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            required
            aria-invalid={isSame}
            aria-describedby={isSame ? `${id}-error` : undefined}
            className={field}
          />
        </label>
      </div>
      {isSame ? (
        <p id={`${id}-error`} role="alert" className="text-caption text-danger-fg">
          {t('sameTimes')}
        </p>
      ) : null}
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
