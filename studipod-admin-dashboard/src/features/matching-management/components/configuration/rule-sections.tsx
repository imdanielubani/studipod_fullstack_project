'use client';

import { Check, Lock } from 'lucide-react';

import { FieldMessage } from '@/components/ui/text-field';
import {
  SelectField,
  SwitchField,
} from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import {
  SORT_OPTIONS,
  TIMEZONE_RANGES,
  WEEKDAYS,
  type MatchingSettings,
  type SortOption,
  type TimezoneRange,
  type Weekday,
} from '../../api/contract';
import { FIXED_RULES, SORT_LABELS, TIMEZONE_LABELS, WEEKDAY_LABELS } from '../../lib/rules';
import { NumberField, SettingsCard } from '../matching-ui';
import type { DraftUpdate } from './score-section';

type SectionProps = {
  draft: MatchingSettings;
  update: DraftUpdate;
  errors: Record<string, string>;
  canManage: boolean;
  index: number;
};

/** Who can appear: the rules the backend always applies, shown for reference. */
export function FixedRulesSection({ index }: { index: number }) {
  return (
    <SettingsCard
      index={index}
      title="Who can appear"
      subtitle="StudiPod always applies these rules to keep Discover safe. They can’t be changed here."
    >
      <ul className="grid gap-3 md:grid-cols-2">
        {FIXED_RULES.map((rule) => (
          <li key={rule.title} className="flex gap-3 rounded-lg bg-canvas p-3.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface text-icon shadow-elevation-xs">
              <Lock aria-hidden className="size-3.5" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-body-sm font-medium text-fg">{rule.title}</p>
              <p className="text-caption text-fg-secondary">{rule.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </SettingsCard>
  );
}

/** Discover defaults: the filters a candidate starts with, sorting and list size. */
export function DiscoverSection({ draft, update, errors, canManage, index }: SectionProps) {
  const defaults = draft.discoverDefaults;
  const setDefault = (change: Partial<MatchingSettings['discoverDefaults']>) =>
    update((current) => ({
      ...current,
      discoverDefaults: { ...current.discoverDefaults, ...change },
    }));
  const toggleSort = (option: SortOption) =>
    update((current) => {
      const isOn = current.sortOptions.includes(option);
      const next = isOn
        ? current.sortOptions.filter((item) => item !== option)
        : SORT_OPTIONS.filter((item) => item === option || current.sortOptions.includes(item));
      return { ...current, sortOptions: next };
    });
  const hours = Number.isFinite(draft.nearTimezoneHours) ? draft.nearTimezoneHours : 2;

  return (
    <SettingsCard
      index={index}
      title="Discover"
      subtitle="What candidates see first in Find partners. They can still change the filters themselves."
    >
      <div className="flex flex-col gap-4 rounded-lg border border-line p-4">
        <SwitchField
          label="Match my schedule"
          description="Starts with people who share at least one of their exam days and times. Off for candidates who picked none."
          checked={defaults.matchSchedule}
          onChange={(matchSchedule) => setDefault({ matchSchedule })}
          disabled={!canManage}
        />
        <SwitchField
          label="Start at My country"
          description="The Country filter starts at the candidate’s own country. They can choose another or All countries."
          checked={defaults.onlyMyCountry}
          onChange={(onlyMyCountry) => setDefault({ onlyMyCountry })}
          disabled={!canManage}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Timezone filter"
          value={defaults.timezone}
          onChange={(value) => setDefault({ timezone: value as TimezoneRange })}
          options={TIMEZONE_RANGES.map((range) => ({
            value: range,
            label: TIMEZONE_LABELS[range](hours),
          }))}
          disabled={!canManage}
        />
        <NumberField
          label="Near means within"
          value={draft.nearTimezoneHours}
          onChange={(nearTimezoneHours) => update((current) => ({ ...current, nearTimezoneHours }))}
          limits="nearTimezoneHours"
          unit="hours"
          disabled={!canManage}
          error={errors.nearTimezoneHours}
        />
        <NumberField
          label="Cards per page"
          value={draft.pageSize}
          onChange={(pageSize) => update((current) => ({ ...current, pageSize }))}
          limits="pageSize"
          unit="cards"
          helper="Before “Show more”."
          disabled={!canManage}
          error={errors.pageSize}
        />
        <NumberField
          label="Online now means active within"
          value={draft.onlineWindowMinutes}
          onChange={(onlineWindowMinutes) =>
            update((current) => ({ ...current, onlineWindowMinutes }))
          }
          limits="onlineWindowMinutes"
          unit="minutes"
          disabled={!canManage}
          error={errors.onlineWindowMinutes}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-body-md font-medium text-fg">Sort options offered</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SORT_OPTIONS.map((option) => {
            const isOn = draft.sortOptions.includes(option);
            const isLocked = option === 'best';
            return (
              <label
                key={option}
                className={cn(
                  'flex items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors',
                  isOn ? 'border-focus bg-brand-soft/60' : 'border-line hover:bg-canvas',
                  (isLocked || !canManage) && 'cursor-not-allowed',
                )}
              >
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={isOn}
                  disabled={isLocked || !canManage}
                  onChange={() => toggleSort(option)}
                />
                <span
                  aria-hidden
                  className={cn(
                    'grid size-[18px] shrink-0 place-items-center rounded border transition-colors peer-focus-visible:shadow-focus',
                    isOn
                      ? 'border-action bg-action text-on-brand'
                      : 'border-line-strong bg-surface',
                  )}
                >
                  {isOn ? <Check className="size-3" strokeWidth={3} /> : null}
                </span>
                <span className="min-w-0 flex-1 text-body-sm text-fg">{SORT_LABELS[option]}</span>
                {isLocked ? <span className="text-caption text-fg-tertiary">Always on</span> : null}
              </label>
            );
          })}
        </div>
        {errors.sortOptions ? <FieldMessage tone="error">{errors.sortOptions}</FieldMessage> : null}
      </fieldset>
    </SettingsCard>
  );
}

/** Connection requests: expiry, note length, the weekly allowance and asking again. */
export function RequestsSection({ draft, update, errors, canManage, index }: SectionProps) {
  return (
    <SettingsCard
      index={index}
      title="Connection requests"
      subtitle="How requests from Discover work. Free is the only plan today, so the weekly limit applies to everyone."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Requests expire after"
          value={draft.requestExpiryDays}
          onChange={(requestExpiryDays) => update((current) => ({ ...current, requestExpiryDays }))}
          limits="requestExpiryDays"
          unit="days"
          disabled={!canManage}
          error={errors.requestExpiryDays}
        />
        <NumberField
          label="Longest note with a request"
          value={draft.noteMaxLength}
          onChange={(noteMaxLength) => update((current) => ({ ...current, noteMaxLength }))}
          limits="noteMaxLength"
          unit="characters"
          disabled={!canManage}
          error={errors.noteMaxLength}
        />
        <NumberField
          label="Requests a week (Free)"
          value={draft.weeklyRequestLimit}
          onChange={(weeklyRequestLimit) =>
            update((current) => ({ ...current, weeklyRequestLimit }))
          }
          limits="weeklyRequestLimit"
          unit="a week"
          helper="Accepting requests and messaging partners don’t count."
          disabled={!canManage}
          error={errors.weeklyRequestLimit}
        />
        <SelectField
          label="Allowance resets on"
          value={draft.limitResetDay}
          onChange={(value) =>
            update((current) => ({ ...current, limitResetDay: value as Weekday }))
          }
          options={WEEKDAYS.map((day) => ({ value: day, label: WEEKDAY_LABELS[day] }))}
          helper="At midnight UTC."
          disabled={!canManage}
        />
        <NumberField
          label="Wait before asking again after a decline"
          value={draft.reaskCooldownDays}
          onChange={(reaskCooldownDays) => update((current) => ({ ...current, reaskCooldownDays }))}
          limits="reaskCooldownDays"
          unit="days"
          helper="0 lets them ask again straight away."
          disabled={!canManage}
          error={errors.reaskCooldownDays}
          className="sm:col-span-2 sm:max-w-[calc(50%-8px)]"
        />
      </div>
    </SettingsCard>
  );
}
