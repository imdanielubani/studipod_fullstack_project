'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/text-field';
import { SwitchField } from '@/features/examination-management/components/shared/controls';

import { VISIBILITIES, type BookingSettings } from '../../api/contract';
import {
  SETTINGS_LIMITS,
  VISIBILITY_DETAILS,
  VISIBILITY_LABELS,
  formatMinutes,
} from '../../lib/format';
import { NumberField, SettingsCard } from '../bookings-ui';

export type DraftUpdate = (change: (current: BookingSettings) => BookingSettings) => void;

type SectionProps = {
  draft: BookingSettings;
  update: DraftUpdate;
  errors: Record<string, string>;
  canManage: boolean;
  index: number;
};

/** Requests: how long they wait for an answer, and which lengths candidates can pick. */
export function RequestsSection({ draft, update, errors, canManage, index }: SectionProps) {
  const [newLength, setNewLength] = useState(NaN);
  const custom = draft.customLength;
  const { min, max } = SETTINGS_LIMITS.sessionLength;
  const canAdd =
    Number.isInteger(newLength) &&
    newLength >= min &&
    newLength <= max &&
    !draft.sessionLengths.includes(newLength) &&
    draft.sessionLengths.length < SETTINGS_LIMITS.sessionLengthCount.max;

  const addLength = () => {
    if (!canAdd) return;
    update((current) => ({
      ...current,
      sessionLengths: [...current.sessionLengths, newLength].sort((a, b) => a - b),
    }));
    setNewLength(NaN);
  };

  const setCustom = (change: Partial<BookingSettings['customLength']>) =>
    update((current) => ({ ...current, customLength: { ...current.customLength, ...change } }));

  return (
    <SettingsCard
      index={index}
      title="Requests and lengths"
      subtitle="How long a request waits for an answer, and the session lengths New session offers."
    >
      <NumberField
        label="Requests expire after"
        value={draft.requestExpiryDays}
        onChange={(requestExpiryDays) => update((current) => ({ ...current, requestExpiryDays }))}
        limits={SETTINGS_LIMITS.requestExpiryDays}
        unit="days"
        helper="Or at the start time, if that comes first."
        disabled={!canManage}
        error={errors.requestExpiryDays}
        className="sm:max-w-[calc(50%-8px)]"
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-body-md font-medium text-fg">Lengths offered</legend>
        <ul className="flex flex-wrap gap-2" aria-label="Lengths offered">
          {draft.sessionLengths.map((length) => (
            <li
              key={length}
              className="flex h-9 items-center gap-1 rounded-full border border-line bg-canvas pr-1 pl-3.5 text-body-sm text-fg"
            >
              {formatMinutes(length)}
              {canManage ? (
                <button
                  type="button"
                  aria-label={`Remove ${formatMinutes(length)}`}
                  disabled={draft.sessionLengths.length <= SETTINGS_LIMITS.sessionLengthCount.min}
                  onClick={() =>
                    update((current) => ({
                      ...current,
                      sessionLengths: current.sessionLengths.filter((item) => item !== length),
                    }))
                  }
                  className="grid size-7 place-items-center rounded-full text-icon transition-colors hover:bg-subtle hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              ) : (
                <span className="w-2.5" />
              )}
            </li>
          ))}
        </ul>
        {errors.sessionLengths ? (
          <FieldMessage tone="error">{errors.sessionLengths}</FieldMessage>
        ) : null}
        {canManage ? (
          <div className="mt-2 flex items-end gap-2 sm:max-w-[calc(50%-8px)]">
            <NumberField
              label="Add a length"
              value={newLength}
              onChange={setNewLength}
              limits={SETTINGS_LIMITS.sessionLength}
              unit="minutes"
              className="flex-1"
            />
            <Button variant="secondary" onClick={addLength} disabled={!canAdd}>
              <Plus aria-hidden className="size-4" />
              Add
            </Button>
          </div>
        ) : null}
        <p className="text-caption text-fg-secondary">
          Up to {SETTINGS_LIMITS.sessionLengthCount.max} lengths, each from {min} to {max} minutes.
        </p>
      </fieldset>

      <div className="flex flex-col gap-4 rounded-lg border border-line p-4">
        <SwitchField
          label="Allow a custom length"
          description="Candidates can type their own length between the limits below."
          checked={custom.enabled}
          onChange={(enabled) => setCustom({ enabled })}
          disabled={!canManage}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Shortest custom length"
            value={custom.min}
            onChange={(value) => setCustom({ min: value })}
            limits={SETTINGS_LIMITS.customLength}
            unit="minutes"
            disabled={!canManage || !custom.enabled}
            error={errors['customLength.min']}
          />
          <NumberField
            label="Longest custom length"
            value={custom.max}
            onChange={(value) => setCustom({ max: value })}
            limits={SETTINGS_LIMITS.customLength}
            unit="minutes"
            disabled={!canManage || !custom.enabled}
            error={errors['customLength.max']}
          />
        </div>
      </div>
    </SettingsCard>
  );
}

/** Who can join: the visibility options and how many people each holds. */
export function VisibilitySection({ draft, update, errors, canManage, index }: SectionProps) {
  return (
    <SettingsCard
      index={index}
      title="Who can join"
      subtitle="The visibility options in New session, and the most people each one holds, organiser included."
    >
      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
        {VISIBILITIES.map((visibility) => {
          const isLocked = visibility === 'private';
          return (
            <li
              key={visibility}
              className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-start"
            >
              <div className="flex flex-col gap-1">
                <SwitchField
                  label={VISIBILITY_LABELS[visibility]}
                  description={
                    isLocked
                      ? `${VISIBILITY_DETAILS[visibility]} Always on.`
                      : VISIBILITY_DETAILS[visibility]
                  }
                  checked={draft.visibility[visibility]}
                  onChange={(isOn) =>
                    update((current) => ({
                      ...current,
                      visibility: { ...current.visibility, [visibility]: isOn },
                    }))
                  }
                  disabled={!canManage || isLocked}
                />
                {errors[`visibility.${visibility}`] ? (
                  <FieldMessage tone="error">{errors[`visibility.${visibility}`]}</FieldMessage>
                ) : null}
              </div>
              <NumberField
                label={`Most people in ${VISIBILITY_LABELS[visibility]} sessions`}
                value={draft.maxPeople[visibility]}
                onChange={(value) =>
                  update((current) => ({
                    ...current,
                    maxPeople: { ...current.maxPeople, [visibility]: value },
                  }))
                }
                limits={SETTINGS_LIMITS.maxPeople}
                unit="people"
                disabled={!canManage || !draft.visibility[visibility]}
                error={errors[`maxPeople.${visibility}`]}
              />
            </li>
          );
        })}
      </ul>
    </SettingsCard>
  );
}

/** Timing: late cancellations, joining, no-shows and Practise now invitations. */
export function TimingSection({ draft, update, errors, canManage, index }: SectionProps) {
  return (
    <SettingsCard
      index={index}
      title="Timing"
      subtitle="When cancelling counts as late, when the room opens and when a no-show can be marked."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Late cancellation within"
          value={draft.lateCancellationHours}
          onChange={(lateCancellationHours) =>
            update((current) => ({ ...current, lateCancellationHours }))
          }
          limits={SETTINGS_LIMITS.lateCancellationHours}
          unit="hours of the start"
          helper="Late cancellations count as a strike. 0 means never late."
          disabled={!canManage}
          error={errors.lateCancellationHours}
        />
        <NumberField
          label="Join opens"
          value={draft.joinOpensMinutes}
          onChange={(joinOpensMinutes) => update((current) => ({ ...current, joinOpensMinutes }))}
          limits={SETTINGS_LIMITS.joinOpensMinutes}
          unit="minutes before"
          disabled={!canManage}
          error={errors.joinOpensMinutes}
        />
        <NumberField
          label="No-show can be marked"
          value={draft.noShowAfterMinutes}
          onChange={(noShowAfterMinutes) =>
            update((current) => ({ ...current, noShowAfterMinutes }))
          }
          limits={SETTINGS_LIMITS.noShowAfterMinutes}
          unit="minutes after"
          helper="After the start, if someone hasn’t joined."
          disabled={!canManage}
          error={errors.noShowAfterMinutes}
        />
        <NumberField
          label="Practise now invites last"
          value={draft.practiseNowExpirySeconds}
          onChange={(practiseNowExpirySeconds) =>
            update((current) => ({ ...current, practiseNowExpirySeconds }))
          }
          limits={SETTINGS_LIMITS.practiseNowExpirySeconds}
          unit="seconds"
          disabled={!canManage}
          error={errors.practiseNowExpirySeconds}
        />
      </div>
    </SettingsCard>
  );
}

/** The weekly allowance and when a candidate is flagged or restricted. */
export function ReliabilitySection({ draft, update, errors, canManage, index }: SectionProps) {
  const setReliability = (change: Partial<BookingSettings['reliability']>) =>
    update((current) => ({ ...current, reliability: { ...current.reliability, ...change } }));
  return (
    <SettingsCard
      index={index}
      title="Allowance and reliability"
      subtitle="Free is the only plan today, so the weekly limit applies to everyone. A strike is a late cancellation or a no-show that wasn’t cleared."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Sessions a week (Free)"
          value={draft.weeklyBookingLimit}
          onChange={(weeklyBookingLimit) =>
            update((current) => ({ ...current, weeklyBookingLimit }))
          }
          limits={SETTINGS_LIMITS.weeklyBookingLimit}
          unit="a week"
          helper="Sessions a candidate can propose in 7 days, Practise now included. Accepting doesn’t count."
          disabled={!canManage}
          error={errors.weeklyBookingLimit}
        />
        <NumberField
          label="Count strikes over the last"
          value={draft.reliability.windowDays}
          onChange={(windowDays) => setReliability({ windowDays })}
          limits={SETTINGS_LIMITS.windowDays}
          unit="days"
          disabled={!canManage}
          error={errors['reliability.windowDays']}
        />
        <NumberField
          label="Flag a candidate at"
          value={draft.reliability.flagAfterStrikes}
          onChange={(flagAfterStrikes) => setReliability({ flagAfterStrikes })}
          limits={SETTINGS_LIMITS.flagAfterStrikes}
          unit="strikes"
          helper="They appear in Problems › Reliability."
          disabled={!canManage}
          error={errors['reliability.flagAfterStrikes']}
        />
        <NumberField
          label="Suggested restriction"
          value={draft.reliability.restrictionDays}
          onChange={(restrictionDays) => setReliability({ restrictionDays })}
          limits={SETTINGS_LIMITS.restrictionDays}
          unit="days"
          helper="Filled in when you restrict someone. You can change it each time."
          disabled={!canManage}
          error={errors['reliability.restrictionDays']}
        />
      </div>
    </SettingsCard>
  );
}
