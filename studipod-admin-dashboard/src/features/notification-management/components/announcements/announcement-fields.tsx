'use client';

import { CalendarClock, Check, Loader2, Users, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { TextField } from '@/components/ui/text-field';
import { FilterMenu } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import { ANNOUNCEMENT_LIMITS, type AudienceOption, type AudienceOptions } from '../../api/contract';
import {
  browserTimeZone,
  candidates,
  scheduleBounds,
  suggestedSchedule,
  type AnnouncementDraft,
  type DraftProblems,
} from '../../lib/announcements';

/** Opens and fades in a panel; the global reduced-motion rule turns it off. */
const REVEAL =
  'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-200 motion-safe:ease-ui-out';

/** A card with a checkbox or radio, as in "Send it as". */
export function OptionCard({
  type = 'checkbox',
  name,
  label,
  detail,
  isChecked,
  isDisabled = false,
  onToggle,
}: {
  type?: 'checkbox' | 'radio';
  name?: string;
  label: string;
  detail: ReactNode;
  isChecked: boolean;
  isDisabled?: boolean;
  onToggle?: () => void;
}) {
  return (
    <label
      className={cn(
        'flex items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors',
        isChecked ? 'border-focus bg-brand-soft/60' : 'border-line hover:bg-canvas',
        isDisabled ? 'cursor-not-allowed' : 'cursor-pointer',
      )}
    >
      <input
        type={type}
        name={name}
        className="peer sr-only"
        checked={isChecked}
        disabled={isDisabled}
        onChange={() => onToggle?.()}
      />
      <span
        aria-hidden
        className={cn(
          'mt-0.5 grid size-[18px] shrink-0 place-items-center border transition-colors peer-focus-visible:shadow-focus',
          type === 'radio' ? 'rounded-full' : 'rounded',
          isChecked ? 'border-action bg-action text-on-brand' : 'border-line-strong bg-surface',
          isDisabled && 'opacity-60',
        )}
      >
        {isChecked ? (
          type === 'radio' ? (
            <span className="size-2 rounded-full bg-on-brand" />
          ) : (
            <Check className="size-3" strokeWidth={3} />
          )
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body-sm font-medium text-fg">{label}</span>
        <span className="text-caption text-fg-secondary">{detail}</span>
      </span>
    </label>
  );
}

/** Chosen countries or exams as removable chips, and a searchable menu to add one. */
function ChipPicker({
  label,
  addLabel,
  options,
  chosen,
  onChange,
}: {
  label: string;
  addLabel: string;
  options: ReadonlyArray<AudienceOption>;
  chosen: ReadonlyArray<string>;
  onChange: (next: ReadonlyArray<string>) => void;
}) {
  const left = options.filter((option) => !chosen.includes(option.value));
  const isFull = chosen.length >= ANNOUNCEMENT_LIMITS.audienceItems;
  const labelOf = (value: string) =>
    options.find((option) => option.value === value)?.label ?? value;
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p className="text-body-sm font-medium text-fg">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        {chosen.map((value) => (
          <span
            key={value}
            className={cn(
              'inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-subtle py-1 pr-1 pl-3 text-body-sm text-fg',
              'motion-safe:animate-in motion-safe:duration-150 motion-safe:fade-in-0 motion-safe:zoom-in-95',
            )}
          >
            <span className="min-w-0 truncate">{labelOf(value)}</span>
            <button
              type="button"
              aria-label={`Remove ${labelOf(value)}`}
              onClick={() => onChange(chosen.filter((item) => item !== value))}
              className="grid size-6 shrink-0 place-items-center rounded-full text-icon transition-colors hover:bg-line hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </span>
        ))}
        {left.length > 0 && !isFull ? (
          <FilterMenu
            label={addLabel}
            options={left}
            value=""
            width={288}
            onChange={(value) => onChange([...chosen, value])}
            className="h-8 px-3 text-body-sm"
          />
        ) : null}
      </div>
    </div>
  );
}

export type AudienceCountState = {
  count: number | undefined;
  isCounting: boolean;
  isError: boolean;
};

/** Who gets it: everyone, or by home country and exam; optionally verified emails only. */
export function AudienceField({
  draft,
  set,
  options,
  everyone,
  reach,
  problems,
}: {
  draft: AnnouncementDraft;
  set: (patch: Partial<AnnouncementDraft>) => void;
  options: AudienceOptions | undefined;
  /** Every active candidate. */
  everyone: number;
  reach: AudienceCountState;
  problems: DraftProblems;
}) {
  const isSome = draft.audienceMode === 'some';
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-body-md font-medium text-fg">Who gets it</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <OptionCard
          type="radio"
          name="announcement-audience"
          label="Every active candidate"
          detail={`${candidates(everyone)} today.`}
          isChecked={!isSome}
          onToggle={() => set({ audienceMode: 'everyone' })}
        />
        <OptionCard
          type="radio"
          name="announcement-audience"
          label="Only some candidates"
          detail="By home country, exam or both."
          isChecked={isSome}
          onToggle={() => set({ audienceMode: 'some' })}
        />
      </div>
      {isSome ? (
        <div className={cn('flex flex-col gap-4 rounded-lg bg-canvas px-3.5 py-3.5', REVEAL)}>
          {options ? (
            <>
              <ChipPicker
                label="Home country"
                addLabel="Add a country"
                options={options.countries}
                chosen={draft.countries}
                onChange={(countries) => set({ countries })}
              />
              <ChipPicker
                label="Exam"
                addLabel="Add an exam"
                options={options.exams}
                chosen={draft.exams}
                onChange={(exams) => set({ exams })}
              />
              <p className="text-caption text-fg-secondary">
                Candidates match any country you add and any exam you add. With both, they need one
                of each. Exams come from their profile.
              </p>
            </>
          ) : (
            <p className="flex items-center gap-2 text-body-sm text-fg-secondary">
              <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
              Loading the countries and exams…
            </p>
          )}
          {problems.audience ? (
            <p role="alert" className="text-body-sm text-danger-fg">
              {problems.audience}
            </p>
          ) : null}
        </div>
      ) : null}
      <OptionCard
        label="Only candidates with a verified email"
        detail="Leaves out people who haven’t confirmed their email address yet."
        isChecked={draft.verifiedOnly}
        onToggle={() => set({ verifiedOnly: !draft.verifiedOnly })}
      />
      <ReachLine reach={reach} />
    </fieldset>
  );
}

function ReachLine({ reach }: { reach: AudienceCountState }) {
  const text = reach.isError
    ? 'We couldn’t count this audience right now. You can still review it.'
    : reach.count === undefined
      ? 'Counting candidates…'
      : `Reaches ${candidates(reach.count)} right now.`;
  return (
    <p
      role="status"
      aria-live="polite"
      className="mt-1 flex items-center gap-2 text-body-sm font-medium text-fg"
    >
      {reach.isCounting ? (
        <Loader2 aria-hidden className="size-4 shrink-0 text-icon-brand motion-safe:animate-spin" />
      ) : (
        <Users aria-hidden className="size-4 shrink-0 text-icon-brand" />
      )}
      <span className={cn('transition-opacity', reach.isCounting && 'opacity-60')}>{text}</span>
    </p>
  );
}

/** Send now, or at a date and time in the administrator's time zone. */
export function ScheduleField({
  draft,
  set,
  problem,
  now,
}: {
  draft: AnnouncementDraft;
  set: (patch: Partial<AnnouncementDraft>) => void;
  problem: string | undefined;
  now: number;
}) {
  const isLater = draft.sendMode === 'later';
  const bounds = scheduleBounds(now);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-body-md font-medium text-fg">When</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <OptionCard
          type="radio"
          name="announcement-when"
          label="Send now"
          detail="Goes out as soon as you confirm the code."
          isChecked={!isLater}
          onToggle={() => set({ sendMode: 'now' })}
        />
        <OptionCard
          type="radio"
          name="announcement-when"
          label="Schedule for later"
          detail="Up to 30 days ahead. You can cancel it until it starts."
          isChecked={isLater}
          onToggle={() =>
            set({
              sendMode: 'later',
              ...(draft.date && draft.time ? {} : suggestedSchedule(now)),
            })
          }
        />
      </div>
      {isLater ? (
        <div className={cn('flex flex-col gap-2 rounded-lg bg-canvas px-3.5 py-3.5', REVEAL)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Date"
              type="date"
              value={draft.date}
              min={bounds.min}
              max={bounds.max}
              onChange={(event) => set({ date: event.target.value })}
              isInvalid={problem !== undefined}
            />
            <TextField
              label="Time"
              type="time"
              value={draft.time}
              onChange={(event) => set({ time: event.target.value })}
              isInvalid={problem !== undefined}
            />
          </div>
          {problem ? (
            <p role="alert" className="text-body-sm text-danger-fg">
              {problem}
            </p>
          ) : null}
          <p className="flex items-start gap-2 text-caption text-fg-secondary">
            <CalendarClock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {`In your time zone, ${browserTimeZone()}. At least 10 minutes from now, and not within 10 minutes of another announcement.`}
            </span>
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}
