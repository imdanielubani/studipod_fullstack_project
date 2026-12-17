'use client';

import {
  BookOpen,
  CalendarCheck,
  Hourglass,
  ListChecks,
  Newspaper,
  Sunrise,
  Users,
} from 'lucide-react';

import {
  SelectField,
  SwitchField,
} from '@/features/examination-management/components/shared/controls';

import type { DigestsRule, SetupRule } from '../../api/contract';
import {
  AVAILABILITY_FIRST_DAYS,
  AVAILABILITY_SECOND_DAYS,
  FINISH_SETUP_DAYS,
  FINISH_SETUP_HOURS,
  SEND_AT_HOURS,
  daysAfterFinishingLabel,
  daysAfterSignUpLabel,
  hourLabel,
  hoursAfterLabel,
  setupProblems,
} from '../../lib/rules';
import { RuleSection } from './rule-sections';

const was = (changed: boolean, label: string) =>
  changed ? `Was ${label.charAt(0).toLowerCase()}${label.slice(1)}` : undefined;

/** The preset choices plus the saved value, so a value set elsewhere still shows. */
function numberOptions(presets: readonly number[], current: number, label: (n: number) => string) {
  return [...new Set([...presets, current])]
    .sort((a, b) => a - b)
    .map((value) => ({ value: String(value), label: label(value) }));
}

type NumberKey<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T];

/** Getting started: finish setting up, the exam countdown, study days and the morning hour. */
export function SetupSections({
  saved,
  draft,
  onChange,
  disabled,
}: {
  saved: SetupRule;
  draft: SetupRule;
  onChange: (next: SetupRule) => void;
  disabled: boolean;
}) {
  const problems = setupProblems(draft);
  const set = <K extends keyof SetupRule>(key: K, value: SetupRule[K]) =>
    onChange({ ...draft, [key]: value });
  const timing = (
    key: NumberKey<SetupRule>,
    label: string,
    presets: readonly number[],
    format: (value: number) => string,
    isOff: boolean,
    error?: string,
  ) => (
    <SelectField
      label={label}
      value={String(draft[key])}
      disabled={disabled || isOff}
      options={numberOptions(presets, draft[key], format)}
      onChange={(value) => set(key, Number(value))}
      error={error}
      helper={was(draft[key] !== saved[key], format(saved[key]))}
    />
  );
  return (
    <>
      <RuleSection
        icon={ListChecks}
        title="Finish setting up"
        description="For people who signed up but haven’t finished their profile."
        index={0}
      >
        <SwitchField
          label="Send finish setting up reminders"
          description="In the app, by push and by email (verified addresses only). They stop once the profile is finished and link to where the person left off."
          checked={draft.finishSetup}
          disabled={disabled}
          onChange={(value) => set('finishSetup', value)}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          {timing(
            'finishSetupFirstHours',
            'First reminder',
            FINISH_SETUP_HOURS,
            hoursAfterLabel,
            !draft.finishSetup,
          )}
          {timing(
            'finishSetupSecondDays',
            'Second reminder',
            FINISH_SETUP_DAYS,
            daysAfterSignUpLabel,
            !draft.finishSetup,
            problems.finishSetupSecondDays,
          )}
        </div>
      </RuleSection>
      <RuleSection
        icon={Hourglass}
        title="Exam countdown"
        description="For people with an exam month in their profile, counted to the 1st of that month."
        index={1}
      >
        <SwitchField
          label="Send the exam countdown"
          description="30 days and 7 days before, in the app, by push and by email. The day before, in the app and by push."
          checked={draft.examCountdown}
          disabled={disabled}
          onChange={(value) => set('examCountdown', value)}
        />
      </RuleSection>
      <RuleSection
        icon={CalendarCheck}
        title="Study days"
        description="For people who finished setting up without adding any study days."
        index={2}
      >
        <SwitchField
          label="Remind people to add study days"
          description="In the app, by push and by email, linking to Availability. Two reminders at most."
          checked={draft.availabilityNudge}
          disabled={disabled}
          onChange={(value) => set('availabilityNudge', value)}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          {timing(
            'availabilityFirstDays',
            'First reminder',
            AVAILABILITY_FIRST_DAYS,
            daysAfterFinishingLabel,
            !draft.availabilityNudge,
          )}
          {timing(
            'availabilitySecondDays',
            'Second reminder',
            AVAILABILITY_SECOND_DAYS,
            daysAfterFinishingLabel,
            !draft.availabilityNudge,
            problems.availabilitySecondDays,
          )}
        </div>
      </RuleSection>
      <RuleSection
        icon={Sunrise}
        title="Time of day"
        description="In each person’s own time zone."
        index={3}
      >
        <div className="sm:max-w-[50%]">
          {timing('sendAtHour', 'Send from', SEND_AT_HOURS, hourLabel, false)}
        </div>
        <p className="text-body-sm text-fg-secondary">
          Reminders, new people and the weekly summary go between this hour and 9:00 PM. Quiet hours
          still hold back push.
        </p>
      </RuleSection>
    </>
  );
}

/** Updates: new people on your exam, new exams in the directory and the weekly summary. */
export function DigestsSections({
  draft,
  onChange,
  disabled,
}: {
  draft: DigestsRule;
  onChange: (next: DigestsRule) => void;
  disabled: boolean;
}) {
  const set = <K extends keyof DigestsRule>(key: K, value: DigestsRule[K]) =>
    onChange({ ...draft, [key]: value });
  return (
    <>
      <RuleSection
        icon={Users}
        title="New people on your exam"
        description="At most once a week, when people Find partners can show started preparing for the same exam."
        index={0}
      >
        <SwitchField
          label="Tell people about new people on their exam"
          description="In the app and by push."
          checked={draft.newPeople}
          disabled={disabled}
          onChange={(value) => set('newPeople', value)}
        />
        <SwitchField
          label="Also send it by email"
          description="Off by default."
          checked={draft.newPeopleEmail}
          disabled={disabled || !draft.newPeople}
          onChange={(value) => set('newPeopleEmail', value)}
        />
      </RuleSection>
      <RuleSection
        icon={BookOpen}
        title="New in the Exam directory"
        description="Once a day, when exams are added for a person’s home country."
        index={1}
      >
        <SwitchField
          label="Tell people about new exams"
          description="In the app. Never by email."
          checked={draft.newExams}
          disabled={disabled}
          onChange={(value) => set('newExams', value)}
        />
        <SwitchField
          label="Also send it by push"
          description="Off by default."
          checked={draft.newExamsPush}
          disabled={disabled || !draft.newExams}
          onChange={(value) => set('newExamsPush', value)}
        />
      </RuleSection>
      <RuleSection
        icon={Newspaper}
        title="Weekly summary"
        description="Monday morning: sessions this week, new partners, unread conversations and days to the exam. Skipped when there’s nothing new."
        index={2}
      >
        <SwitchField
          label="Send the weekly summary"
          description="In the app and by email."
          checked={draft.weeklySummary}
          disabled={disabled}
          onChange={(value) => set('weeklySummary', value)}
        />
        <SwitchField
          label="Also send it by push"
          description="Off by default."
          checked={draft.weeklySummaryPush}
          disabled={disabled || !draft.weeklySummary}
          onChange={(value) => set('weeklySummaryPush', value)}
        />
      </RuleSection>
    </>
  );
}
