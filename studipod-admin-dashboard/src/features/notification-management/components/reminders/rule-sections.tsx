'use client';

import {
  BellRing,
  CalendarClock,
  CalendarX,
  CreditCard,
  GraduationCap,
  Lock,
  MoonStar,
  RotateCcw,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import {
  SelectField,
  SwitchField,
} from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import {
  FIRST_BEFORE,
  SECOND_BEFORE,
  type BillingRule,
  type FirstBefore,
  type InactivityRule,
  type SecondBefore,
  type SessionRule,
} from '../../api/contract';
import {
  BEFORE_LABELS,
  COME_BACK_DAYS,
  NO_SECOND,
  NO_SECOND_LABEL,
  billingSwitch,
  billingTiming,
  reminderOrderProblem,
} from '../../lib/rules';
import { enter } from '../notifications-ui';

/** A rule section: icon, title and subtitle on the left, its controls on the right. */
export function RuleSection({
  icon: Icon,
  title,
  description,
  index,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  index: number;
  children: ReactNode;
}) {
  const motion = enter(index);
  return (
    <section
      aria-label={title}
      style={motion.style}
      className={cn(
        'grid gap-5 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:gap-8 md:p-6',
        motion.className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-link"
        >
          <Icon className="size-[18px]" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-h4 font-semibold text-fg">{title}</h2>
          <p className="text-body-sm text-fg-secondary">{description}</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}

const was = (changed: boolean, label: string) =>
  changed ? `Was ${label.toLowerCase()}` : undefined;

/** Session reminders: before, after, and quiet hours. */
export function SessionSections({
  saved,
  draft,
  onChange,
  disabled,
}: {
  saved: SessionRule;
  draft: SessionRule;
  onChange: (next: SessionRule) => void;
  disabled: boolean;
}) {
  const orderProblem = reminderOrderProblem(draft);
  const set = <K extends keyof SessionRule>(key: K, value: SessionRule[K]) =>
    onChange({ ...draft, [key]: value });
  const savedSecond = saved.secondBefore ? BEFORE_LABELS[saved.secondBefore] : NO_SECOND_LABEL;
  return (
    <>
      <RuleSection
        icon={CalendarClock}
        title="Before a session"
        description="Sent to everyone in the session."
        index={0}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="First reminder"
            value={draft.firstBefore}
            disabled={disabled}
            options={FIRST_BEFORE.map((value) => ({ value, label: BEFORE_LABELS[value] }))}
            onChange={(value) => set('firstBefore', value as FirstBefore)}
            helper={was(draft.firstBefore !== saved.firstBefore, BEFORE_LABELS[saved.firstBefore])}
          />
          <SelectField
            label="Second reminder"
            value={draft.secondBefore ?? NO_SECOND}
            disabled={disabled}
            options={[
              ...SECOND_BEFORE.map((value) => ({ value, label: BEFORE_LABELS[value] })),
              { value: NO_SECOND, label: NO_SECOND_LABEL },
            ]}
            onChange={(value) =>
              set('secondBefore', value === NO_SECOND ? null : (value as SecondBefore))
            }
            error={orderProblem ?? undefined}
            helper={was(draft.secondBefore !== saved.secondBefore, savedSecond)}
          />
        </div>
        <SwitchField
          label="Tell people when the room is open"
          description="10 minutes before. The time is set in Video."
          checked={draft.roomOpen}
          disabled={disabled}
          onChange={(value) => set('roomOpen', value)}
        />
      </RuleSection>
      <RuleSection
        icon={CalendarX}
        title="After a session"
        description="Once the session ends."
        index={1}
      >
        <SwitchField
          label="Send “Missed session”"
          description="By email to people who didn’t join, straight after the room closes."
          checked={draft.missedSession}
          disabled={disabled}
          onChange={(value) => set('missedSession', value)}
        />
        <SwitchField
          label="Ask for feedback after a session"
          description="Sends “Rate your session” 15 minutes after a completed session to each person who took part and hasn’t given feedback."
          checked={draft.rateSession}
          disabled={disabled}
          onChange={(value) => set('rateSession', value)}
        />
      </RuleSection>
      <RuleSection
        icon={MoonStar}
        title="Quiet hours"
        description="Each person sets their own quiet hours in Settings."
        index={2}
      >
        <SwitchField
          label="Session reminders ignore quiet hours"
          description="So no one misses an early session."
          checked={draft.ignoreQuietHours}
          disabled={disabled}
          onChange={(value) => set('ignoreQuietHours', value)}
        />
      </RuleSection>
    </>
  );
}

/** Come back and exam day reminders, plus the people never reminded. */
export function InactivitySections({
  saved,
  draft,
  onChange,
  disabled,
}: {
  saved: InactivityRule;
  draft: InactivityRule;
  onChange: (next: InactivityRule) => void;
  disabled: boolean;
}) {
  const set = <K extends keyof InactivityRule>(key: K, value: InactivityRule[K]) =>
    onChange({ ...draft, [key]: value });
  return (
    <>
      <RuleSection
        icon={RotateCcw}
        title="Come back reminders"
        description="For people who haven’t studied for a while."
        index={0}
      >
        <SwitchField
          label="Send come back reminders"
          description="One email, then nothing more until they study again."
          checked={draft.comeBack}
          disabled={disabled}
          onChange={(value) => set('comeBack', value)}
        />
        <SelectField
          label="First reminder"
          value={String(draft.comeBackAfterDays)}
          disabled={disabled || !draft.comeBack}
          options={COME_BACK_DAYS.map((days) => ({
            value: String(days),
            label: `After ${days} days`,
          }))}
          onChange={(value) => set('comeBackAfterDays', Number(value))}
          helper={was(
            draft.comeBackAfterDays !== saved.comeBackAfterDays,
            `after ${saved.comeBackAfterDays} days`,
          )}
          className="sm:max-w-[50%]"
        />
      </RuleSection>
      <RuleSection
        icon={GraduationCap}
        title="Exam days"
        description="For people with an exam date in their profile."
        index={1}
      >
        <SwitchField
          label="Send exam day reminders"
          description="The morning of their exam, with a good luck message."
          checked={draft.examDays}
          disabled={disabled}
          onChange={(value) => set('examDays', value)}
        />
      </RuleSection>
      <RuleSection
        icon={Lock}
        title="Never reminded"
        description="These can’t be changed."
        index={2}
      >
        <SwitchField
          label="Suspended or blocked people"
          description="They get safety messages only."
          checked={false}
          disabled
          onChange={() => undefined}
        />
        <SwitchField
          label="People who asked to be deleted"
          description="They get deletion messages only."
          checked={false}
          disabled
          onChange={() => undefined}
        />
      </RuleSection>
    </>
  );
}

const READ_ONLY = () => undefined;

/** Billing reminders, shown as they will be; nothing can change until billing is live. */
export function BillingSections({ rule }: { rule: BillingRule }) {
  const timing = (key: string, fallback: string) => {
    const label = billingTiming(rule, key, fallback);
    return [{ value: label, label }];
  };
  return (
    <>
      <RuleSection
        icon={CreditCard}
        title="Before a payment"
        description="Sent to people on a paid plan."
        index={0}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Monthly plans"
            value={billingTiming(rule, 'monthlyBefore', '3 days before')}
            options={timing('monthlyBefore', '3 days before')}
            onChange={READ_ONLY}
            disabled
          />
          <SelectField
            label="Yearly plans"
            value={billingTiming(rule, 'yearlyBefore', '14 days before')}
            options={timing('yearlyBefore', '14 days before')}
            onChange={READ_ONLY}
            disabled
          />
          <SelectField
            label="End of a free trial"
            value={billingTiming(rule, 'trialEndsBefore', '2 days before')}
            options={timing('trialEndsBefore', '2 days before')}
            onChange={READ_ONLY}
            disabled
          />
        </div>
      </RuleSection>
      <RuleSection
        icon={BellRing}
        title="When a payment fails"
        description="So people can fix it before they lose access."
        index={1}
      >
        <SwitchField
          label="Tell them straight away"
          description="By email and in the app."
          checked={billingSwitch(rule, 'paymentFailed', true)}
          disabled
          onChange={READ_ONLY}
        />
        <SwitchField
          label="Remind them before each retry"
          description="Up to three times."
          checked={billingSwitch(rule, 'everyRetry', false)}
          disabled
          onChange={READ_ONLY}
        />
      </RuleSection>
      <RuleSection
        icon={Timer}
        title="Minutes"
        description="For plans with a limit on session minutes."
        index={2}
      >
        <SwitchField
          label="Tell people when they’re running low"
          description="When 10% of their minutes are left."
          checked={billingSwitch(rule, 'minutesLow', true)}
          disabled
          onChange={READ_ONLY}
        />
      </RuleSection>
    </>
  );
}
