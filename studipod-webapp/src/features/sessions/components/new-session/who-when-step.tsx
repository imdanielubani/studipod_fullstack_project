'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { RadioCard } from '@/components/ui/radio-card';
import { SelectField } from '@/components/ui/select-field';
import { Avatar } from '@/features/app-shell/components/avatar';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { maxInviteesFor, personOf, type UpcomingSession } from '../../lib/sample-sessions';
import { useBookingRules, useSessionsStore } from '../../lib/sessions-store';
import { FreeTimesSync } from '../free-times-sync';
import {
  addMinutes,
  calendarDays,
  inviteesOf,
  offeredDate,
  onlinePartners,
  START_TIMES,
  type NewSessionDraft,
} from './new-session-data';
import { namesOf } from './new-session-parts';
import { PartnerPicker } from './partner-picker';
import { showDates } from '../../lib/session-dates';

const LABEL = 'text-body-md font-medium text-fg';

type WhoWhenStepProps = {
  draft: NewSessionDraft;
  onChange: (patch: Partial<NewSessionDraft>) => void;
  showErrors: boolean;
  clash: UpcomingSession | null;
};

/** What's missing in Who & when, if anything: the copy key of the first problem. */
type WhoProblem = 'required' | 'nowRequired' | 'tooMany' | null;
type WhenProblem = 'required' | 'dateRequired' | 'startRequired' | null;

export function whoWhenProblems(draft: NewSessionDraft): { who: WhoProblem; when: WhenProblem } {
  if (draft.type === 'now') return { who: draft.nowPartnerId ? null : 'nowRequired', when: null };
  const { maxPeople } = useSessionsStore.getState().rules;
  const extra = draft.invitees.length - maxInviteesFor(draft.visibility, maxPeople);
  let who: WhoProblem = null;
  if (draft.invitees.length === 0) who = 'required';
  else if (extra > 0) who = 'tooMany';
  let when: WhenProblem = null;
  if (!draft.slotId) {
    if (!draft.customDate && !draft.customStart) when = 'required';
    else if (!offeredDate(draft.customDate)) when = 'dateRequired';
    else if (!draft.customStart) when = 'startRequired';
  }
  return { who, when };
}

/**
 * Step 2, Who & when. Scheduled: the partners to invite, the times you're both free, or
 * another date and start (checked against your Upcoming sessions for clashes). Practise
 * now: one partner who is online now, and no time to choose.
 */
export function WhoWhenStep(props: WhoWhenStepProps) {
  return props.draft.type === 'now' ? (
    <PractiseNowPartner {...props} />
  ) : (
    <ScheduledWhoWhen {...props} />
  );
}

function ScheduledWhoWhen({ draft, onChange, showErrors, clash }: WhoWhenStepProps) {
  const t = useTranslations('Sessions.newSession.who');
  const tWhen = useTranslations('Sessions.newSession.when');
  const tDetails = useTranslations('Sessions.newSession.details');
  const ids = useId();
  const isWide = useMediaQuery(TABLET_UP);
  const freeTimes = useSessionsStore((state) => state.freeTimes);
  const rules = useBookingRules();
  const [isAnotherOpen, setIsAnotherOpen] = useState(
    Boolean(draft.customDate || draft.customStart),
  );
  const problems = whoWhenProblems(draft);
  const { names, count } = namesOf(draft);
  const notConnected = inviteesOf(draft).filter((person) => !person.isConnected);
  const showAnother = isWide || isAnotherOpen;
  const isCustomInvalid =
    Boolean(clash) || (showErrors && problems.when !== null && problems.when !== 'required');

  const max = rules.maxPeople[draft.visibility];
  // Too many people shows straight away: it can only happen after choosing Private.
  let whoError: string | undefined;
  if (problems.who === 'tooMany') {
    const extra = draft.invitees.length + 1 - max;
    whoError = t('tooMany', { visibility: draft.visibility, max, extra });
  } else if (showErrors && problems.who) {
    whoError = t(problems.who);
  }

  const chooseCustom = (patch: Partial<NewSessionDraft>) => onChange({ ...patch, slotId: null });

  return (
    <div className="flex enter-stagger flex-col gap-6">
      <FreeTimesSync partnerIds={draft.invitees} minutes={draft.minutes} />
      <div className="flex flex-col gap-3">
        <span id={`${ids}-who`} className={LABEL}>
          {t('label')}
        </span>
        <PartnerPicker
          labelId={`${ids}-who`}
          value={draft.invitees}
          onChange={(invitees) => onChange({ invitees })}
          max={maxInviteesFor(draft.visibility, rules.maxPeople)}
          error={whoError}
        />
        {notConnected.map((person) => (
          <p
            key={person.id}
            className="flex animate-fade-in items-start gap-2 rounded-md bg-info-bg px-3 py-2.5 text-body-sm text-info-fg"
          >
            <ShellIcon name="info" size={16} className="mt-px" />
            <span>{t('notConnectedNote', { firstName: person.firstName })}</span>
          </p>
        ))}
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className={cn(LABEL, 'mb-3')}>
          {isWide ? tWhen('label') : tWhen('labelShort')}
        </legend>
        {freeTimes.slice(0, 3).map((slot) => (
          <RadioCard
            key={slot.id}
            name={`${ids}-slot`}
            value={slot.id}
            checked={draft.slotId === slot.id}
            onChange={() => onChange({ slotId: slot.id, customDate: null, customStart: null })}
            title={tWhen('slot', {
              date: showDates(slot.date),
              start: formatClock(slot.start),
              end: formatClock(addMinutes(slot.start, draft.minutes)),
            })}
            description={
              draft.invitees.length > 0 ? (
                <span className="text-success-fg">{tWhen('bothFree', { names })}</span>
              ) : undefined
            }
            radioSide="start"
          />
        ))}
        {showErrors && problems.when === 'required' ? (
          <FieldMessage>{tWhen('required')}</FieldMessage>
        ) : null}
      </fieldset>

      {showAnother ? (
        <fieldset className="flex animate-fade-in flex-col gap-4">
          <legend className={cn(LABEL, 'mb-4')}>{tWhen('another')}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label={tWhen('date')}
              placeholder={tWhen('datePlaceholder')}
              sheetTitle={tWhen('date')}
              closeLabel={tDetails('close')}
              options={calendarDays().map((day) => ({ value: day.label, label: day.longLabel }))}
              value={offeredDate(draft.customDate)}
              onChange={(customDate) => chooseCustom({ customDate })}
              isInvalid={isCustomInvalid && (Boolean(clash) || problems.when === 'dateRequired')}
              error={
                showErrors && problems.when === 'dateRequired' ? tWhen('dateRequired') : undefined
              }
            />
            <SelectField
              label={tWhen('start')}
              placeholder={tWhen('startPlaceholder')}
              sheetTitle={tWhen('start')}
              closeLabel={tDetails('close')}
              options={START_TIMES.map((time) => ({ value: time, label: formatClock(time) }))}
              value={draft.customStart}
              onChange={(customStart) => chooseCustom({ customStart })}
              isInvalid={isCustomInvalid && (Boolean(clash) || problems.when === 'startRequired')}
              error={
                showErrors && problems.when === 'startRequired' ? tWhen('startRequired') : undefined
              }
            />
          </div>
          {clash ? <ClashAlert clash={clash} /> : null}
        </fieldset>
      ) : (
        <button
          type="button"
          onClick={() => setIsAnotherOpen(true)}
          className="-my-3 self-start rounded-sm py-3 text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {tWhen('anotherLink')}
        </button>
      )}

      {draft.invitees.length > 0 ? (
        <p className="text-caption text-fg-tertiary">{tWhen('timezone', { names, count })}</p>
      ) : null}
    </div>
  );
}

function ClashAlert({ clash }: { clash: UpcomingSession }) {
  const t = useTranslations('Sessions.newSession.when');
  const partner = personOf(clash.partnerId);
  return (
    <div
      role="alert"
      className="flex animate-enter items-start gap-2 rounded-md border border-danger-subtle bg-danger-bg px-3 py-3 text-body-sm"
    >
      <ShellIcon name="alert" size={16} className="mt-px text-icon-danger" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="font-medium text-danger-fg">
          {t('clashTitle', { title: clash.title, name: partner.name })}
        </p>
        <p className="text-fg">
          {t('clashBody', {
            date: showDates(clash.date),
            start: formatClock(clash.start),
            end: formatClock(clash.end),
          })}
        </p>
      </div>
    </div>
  );
}

function PractiseNowPartner({ draft, onChange, showErrors }: WhoWhenStepProps) {
  const t = useTranslations('Sessions.newSession.who');
  const ids = useId();
  const partners = onlinePartners();
  const problems = whoWhenProblems(draft);
  return (
    <div className="flex enter-stagger flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className={cn(LABEL, 'mb-3')}>{t('onlineLabel')}</legend>
        {partners.length === 0 ? (
          <p className="text-body-md text-fg-secondary">{t('noneOnline')}</p>
        ) : null}
        {partners.map((person) => (
          <RadioCard
            key={person.id}
            name={`${ids}-now`}
            value={person.id}
            checked={draft.nowPartnerId === person.id}
            onChange={() => onChange({ nowPartnerId: person.id })}
            title={
              <span className="flex items-center gap-3">
                <span className="relative">
                  <Avatar
                    initials={person.initials}
                    tone={person.tone}
                    photoUrl={person.photoUrl}
                    size={32}
                  />
                  <span
                    aria-hidden
                    className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-surface bg-success"
                  />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{person.name}</span>
                  <span className="text-caption font-normal text-success-fg">{t('online')}</span>
                </span>
              </span>
            }
            radioSide="start"
          />
        ))}
        {showErrors && problems.who ? <FieldMessage>{t(problems.who)}</FieldMessage> : null}
      </fieldset>
      <p className="text-caption text-fg-tertiary">{t('nowNote')}</p>
    </div>
  );
}
