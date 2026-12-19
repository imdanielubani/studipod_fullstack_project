'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { sessionsOverviewOptions } from '@/features/sessions/hooks/use-sessions';
import { PhoneTitle } from '@/features/settings/components/settings-frame';
import { isLiveProfile } from '@/features/settings/hooks/use-own-profile';
import { useSavedTimezone } from '@/features/settings/hooks/use-saved-timezone';
import { settingsHref } from '@/features/settings/lib/sections';
import { formatClock, formatClockAt } from '@/lib/utilities/clock';
import { cn } from '@/lib/utilities/cn';

import type { NotificationPreferences } from '../api';
import { usePreferences } from '../hooks/use-notifications';
import { useRowChoices, useSavePreferences } from '../hooks/use-row-choices';
import {
  CHANNELS,
  DIGESTS,
  DIGEST_TIME,
  NOTIFICATION_SECTIONS,
  channelState,
  reminderChange,
  reminderLead,
  rowChoices,
  rowsIn,
  type Channel,
  type ChannelState,
  type Digest,
  type NotificationRow,
  type RowId,
  type RowChoices,
} from '../lib/notification-rows';
import { nextSessionReminder, reminderDay } from '../lib/next-reminder';

/** Where push stands in this browser, for the Push column. */
export type PushColumn = { isOn: boolean; isAvailable: boolean; hasNote: boolean };

const COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_56px_56px_56px] items-center gap-x-3 md:grid-cols-[minmax(0,1fr)_72px_72px_72px] md:gap-x-6';
const OVERLINE = 'text-[11px] leading-4 font-semibold tracking-[0.88px] uppercase';
const ROW_PADDING = 'px-4 md:px-5';

/** "24 h, 1 h and 10 min". */
const LIST = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** The built-in sample's session the reminder note is about (Sarah Kelly at 19:00). */
const SAMPLE_SESSION = { time: '19:00', partner: 'Sarah Kelly' } as const;

/**
 * Tablet and desktop: "What · In-app · Email · Push", grouped Sessions, Partners, Messages &
 * groups, Account & billing. Session reminders add "Remind me"; group updates the digest.
 */
export function NotificationTable({ push }: { push: PushColumn }) {
  const t = useTranslations('Notifications.Preferences');
  return (
    <section
      aria-label={t('what')}
      className="overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <div
        aria-hidden
        className={cn(COLUMNS, ROW_PADDING, OVERLINE, 'border-b border-line py-3 text-fg-tertiary')}
      >
        <span>{t('what')}</span>
        <span className="text-center">{t('inApp')}</span>
        <span className="text-center">{t('email')}</span>
        <span className="text-center">{t('push')}</span>
      </div>
      {NOTIFICATION_SECTIONS.map((section) => (
        <TableSection key={section} section={section} push={push} />
      ))}
      {push.hasNote ? (
        <p
          className={cn(
            ROW_PADDING,
            'flex items-start gap-2 border-t border-line bg-canvas py-2.5 text-caption text-fg-secondary',
          )}
        >
          <ShellIcon name="info" size={14} className="mt-px shrink-0 text-icon" />
          {t('pushNote')}
        </p>
      ) : null}
    </section>
  );
}

function TableSection({
  section,
  push,
}: {
  section: (typeof NOTIFICATION_SECTIONS)[number];
  push: PushColumn;
}) {
  const t = useTranslations('Notifications.Preferences');
  const headingId = useId();
  return (
    <div role="group" aria-labelledby={headingId} className="border-b border-line last:border-b-0">
      <p id={headingId} className={cn(OVERLINE, ROW_PADDING, 'pt-4 pb-1 text-link')}>
        {t(`sections.${section}`)}
      </p>
      <ul>
        {rowsIn(section).map((entry) => (
          <TableRow key={entry.id} entry={entry} push={push} />
        ))}
      </ul>
    </div>
  );
}

function TableRow({ entry, push }: { entry: NotificationRow; push: PushColumn }) {
  const t = useTranslations('Notifications.Preferences');
  const { choices, stateOf, set } = useRowChoices(entry);
  if (!choices) return null;
  const title = t(`rows.${entry.id}.title`);
  return (
    <li className={cn(ROW_PADDING, 'flex flex-col gap-2 py-3')}>
      <div className={COLUMNS}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-body-md font-medium text-fg">{title}</p>
          <p className="text-body-sm text-fg-secondary">{t(`rows.${entry.id}.body`)}</p>
        </div>
        {CHANNELS.map((channel) => {
          const state = stateOf(channel);
          if (state === 'never') {
            return (
              <NotSent
                key={channel}
                label={t(channel === 'push' ? 'notSentPush' : 'notSent', { group: title })}
              />
            );
          }
          return state === 'always' ? (
            <Always key={channel} label={t('always')} />
          ) : (
            <ChannelSwitch
              key={channel}
              label={t('switchLabel', { channel: t(channel), group: title })}
              checked={choices[channel]}
              isMuted={channel === 'push' && !push.isOn}
              disabled={channel === 'push' && !push.isAvailable}
              onChange={(isOn) => set(channel, isOn)}
            />
          );
        })}
      </div>
      {entry.extra === 'reminders' ? <ReminderChips /> : null}
      {entry.extra === 'digest' ? <DigestSelect entry={entry} /> : null}
    </li>
  );
}

/** "24 hours before" or "10 minutes before" (`short`: "24 h", "10 min"). */
function useReminderLabel() {
  const t = useTranslations('Notifications.Preferences');
  return (minutes: number, short = false) =>
    t(short ? 'reminderShort' : 'reminderBefore', reminderLead(minutes));
}

/** Toggles one reminder lead time and saves the whole kept set. */
function useToggleReminder() {
  const preferences = usePreferences().data;
  const save = useSavePreferences();
  return (minutes: number) => {
    if (preferences) save(reminderChange(preferences, minutes));
  };
}

/** Why there are no chips, or that none is chosen; nothing while some are on. */
function ReminderNote({
  preferences,
  className,
}: {
  preferences: NotificationPreferences;
  className?: string;
}) {
  const t = useTranslations('Notifications.Preferences');
  if (preferences.availableReminderTimes.length === 0) {
    return <p className={cn('text-caption text-fg-secondary', className)}>{t('remindersOff')}</p>;
  }
  if (preferences.reminderTimes.length > 0) return null;
  return (
    <p className={cn('flex items-start gap-1.5 text-caption text-warning-fg', className)}>
      <ShellIcon name="info" size={14} className="mt-px shrink-0" />
      {t('noRemindersChosen')}
    </p>
  );
}

/** "Remind me · ✓ 24 hours before · ✓ 1 hour before · 10 minutes before", from the API. */
function ReminderChips() {
  const t = useTranslations('Notifications.Preferences');
  const preferences = usePreferences().data;
  const toggle = useToggleReminder();
  const label = useReminderLabel();
  const labelId = useId();
  if (!preferences) return null;
  if (preferences.availableReminderTimes.length === 0) {
    return <ReminderNote preferences={preferences} />;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center gap-2">
        <span id={labelId} className="text-caption text-fg-secondary">
          {t('remindMe')}
        </span>
        {preferences.availableReminderTimes.map((minutes) => {
          const isOn = preferences.reminderTimes.includes(minutes);
          return (
            <button
              key={minutes}
              type="button"
              aria-pressed={isOn}
              onClick={() => toggle(minutes)}
              className={cn(
                'inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border px-3 text-caption font-medium',
                'transition-[background-color,border-color,color,transform] duration-160 ease-out active:scale-[0.97]',
                'focus-visible:shadow-focus focus-visible:outline-none',
                isOn
                  ? 'border-line-brand bg-brand-soft text-link'
                  : 'border-line bg-surface text-fg hover:bg-canvas',
              )}
            >
              {isOn ? <ShellIcon name="check" size={12} /> : null}
              {label(minutes)}
            </button>
          );
        })}
      </div>
      <ReminderNote preferences={preferences} />
    </div>
  );
}

/**
 * "Email digest · Daily at 08:00", saved to the account. Only group update emails wait for
 * it, so it is off (with a reason) while email for group updates is off.
 */
function DigestSelect({ entry }: { entry: NotificationRow }) {
  const t = useTranslations('Notifications.Preferences');
  const preferences = usePreferences().data;
  const save = useSavePreferences();
  const id = useId();
  const noteId = useId();
  if (!preferences) return null;
  const isEmailOn = rowChoices(entry, preferences).email;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-caption text-fg-secondary">
          {t('digest')}
        </label>
        <span className="relative">
          <select
            id={id}
            value={preferences.groupDigest}
            disabled={!isEmailOn}
            aria-describedby={isEmailOn ? undefined : noteId}
            onChange={(event) => {
              const next = event.target.value as Digest;
              if (next !== preferences.groupDigest) save({ groupDigest: next });
            }}
            className={cn(
              'h-9 cursor-pointer appearance-none rounded-lg border border-line-strong bg-surface py-0 pr-8 pl-3 text-body-sm text-fg',
              'focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none',
              'disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            {DIGESTS.map((option) => (
              <option key={option} value={option}>
                {t(`digestOptions.${option}`, { time: formatClock(DIGEST_TIME) })}
              </option>
            ))}
          </select>
          <ShellIcon
            name="chev"
            size={14}
            className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-icon"
          />
        </span>
      </div>
      {isEmailOn ? null : (
        <p id={noteId} className="text-caption text-fg-secondary">
          {t('digestNeedsEmail')}
        </p>
      )}
    </div>
  );
}

type StateOf = (channel: Channel) => ChannelState;

/** "In-app, email, push", "In-app, email (always)" or "Off" for a phone row. */
function useChannelSummary() {
  const t = useTranslations('Notifications.Preferences');
  return (choices: RowChoices, stateOf: StateOf) => {
    const names = CHANNELS.filter((channel) => choices[channel]).map((channel) => {
      if (channel === 'email' && stateOf('email') === 'always') return t('emailAlwaysLower');
      return t(`${channel}Lower`);
    });
    if (names.length === 0) return t('channelsOff');
    const text = names.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
}

function useRowSummary() {
  const t = useTranslations('Notifications.Preferences');
  const label = useReminderLabel();
  const channels = useChannelSummary();
  return (
    entry: NotificationRow,
    choices: RowChoices,
    stateOf: StateOf,
    preferences: NotificationPreferences,
  ) => {
    if (entry.extra === 'reminders') {
      if (preferences.reminderTimes.length === 0) return t('noReminders');
      const isAll = CHANNELS.every((channel) => choices[channel]);
      return t('remindSummary', {
        times: LIST.format(preferences.reminderTimes.map((minutes) => label(minutes, true))),
        channels: isAll ? t('allChannels') : channels(choices, stateOf),
      });
    }
    if (entry.extra === 'digest' && choices.email) {
      const withoutEmail = { ...choices, email: false };
      return t(`digestSummary.${preferences.groupDigest}`, {
        channels: channels(withoutEmail, stateOf),
      });
    }
    return channels(choices, stateOf);
  };
}

export const rowHref = (rowId: RowId) => `${settingsHref('notifications')}?row=${rowId}` as Route;

/** Phones: each kind of notification is a row that opens its own page. */
export function PhoneNotificationList() {
  const t = useTranslations('Notifications.Preferences');
  const preferences = usePreferences().data;
  const summary = useRowSummary();
  if (!preferences) return null;
  return (
    <div className="flex flex-col gap-2">
      {NOTIFICATION_SECTIONS.map((section) => (
        <section key={section} aria-label={t(`sections.${section}`)} className="flex flex-col">
          <p className={cn(OVERLINE, 'px-1 pt-2 pb-2 text-fg-tertiary')}>
            {t(`sections.${section}`)}
          </p>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
            {rowsIn(section).map((entry) => {
              const stateOf = (channel: Channel) => channelState(entry, channel, preferences);
              return (
                <li key={entry.id} className="border-b border-line last:border-b-0">
                  <Link
                    href={rowHref(entry.id)}
                    className={cn(
                      'flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors duration-150 ease-out active:bg-subtle',
                      'focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.35)] focus-visible:outline-none',
                    )}
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-body-md font-medium text-fg">
                        {t(`rows.${entry.id}.title`)}
                      </span>
                      <span className="text-caption text-fg-secondary">
                        {summary(entry, rowChoices(entry, preferences), stateOf, preferences)}
                      </span>
                    </span>
                    <ShellIcon name="chev-right" size={16} className="shrink-0 text-icon" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Phones: one kind of notification (design "Session reminders"). */
export function PhoneRowDetail({
  entry,
  email,
  isPushOn,
}: {
  entry: NotificationRow;
  email: string;
  isPushOn: boolean;
}) {
  const t = useTranslations('Notifications.Preferences');
  const { choices, stateOf, set } = useRowChoices(entry);
  if (!choices) return null;
  const title = t(`rows.${entry.id}.title`);
  const isAlways = (channel: Channel) => stateOf(channel) === 'always';
  return (
    <div className="flex animate-enter flex-col gap-4">
      <PhoneTitle title={title} backHref={settingsHref('notifications')} />
      <h2 className="sr-only">{title}</h2>
      <p className="text-body-md text-fg-secondary">{t(`rows.${entry.id}.body`)}.</p>
      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
        <Switch
          label={t('inApp')}
          description={isAlways('inApp') ? t('always') : undefined}
          checked={choices.inApp}
          disabled={isAlways('inApp')}
          onChange={(isOn) => set('inApp', isOn)}
        />
        {stateOf('email') === 'never' ? (
          <NeverSent title={t('email')} line={t('notEmailed')} />
        ) : (
          <Switch
            label={t('email')}
            description={isAlways('email') ? t('always') : email}
            checked={choices.email}
            disabled={isAlways('email')}
            onChange={(isOn) => set('email', isOn)}
          />
        )}
        {stateOf('push') === 'never' ? (
          <NeverSent title={t('push')} line={t('notPushed')} />
        ) : isAlways('push') ? (
          <Switch label={t('push')} description={t('always')} checked disabled onChange={noop} />
        ) : (
          <Switch
            label={t('push')}
            description={
              isPushOn ? undefined : <span className="text-warning-fg">{t('pushFirstPhone')}</span>
            }
            checked={isPushOn && choices.push}
            disabled={!isPushOn}
            onChange={(isOn) => set('push', isOn)}
          />
        )}
      </div>
      {entry.extra === 'reminders' ? <PhoneReminders /> : null}
      {entry.extra === 'digest' ? <DigestSelect entry={entry} /> : null}
    </div>
  );
}

function PhoneReminders() {
  const t = useTranslations('Notifications.Preferences');
  const preferences = usePreferences().data;
  const toggle = useToggleReminder();
  const label = useReminderLabel();
  const headingId = useId();
  if (!preferences) return null;
  return (
    <div className="flex flex-col gap-2">
      <p id={headingId} className={cn(OVERLINE, 'px-1 text-fg-tertiary')}>
        {t('remindMe')}
      </p>
      {preferences.availableReminderTimes.length > 0 ? (
        <div
          role="group"
          aria-labelledby={headingId}
          className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4"
        >
          {preferences.availableReminderTimes.map((minutes) => (
            <Checkbox
              key={minutes}
              label={label(minutes)}
              checked={preferences.reminderTimes.includes(minutes)}
              onChange={() => toggle(minutes)}
            />
          ))}
        </div>
      ) : null}
      <ReminderNote preferences={preferences} className="px-1" />
      <NextReminderLine reminderTimes={preferences.reminderTimes} />
    </div>
  );
}

/**
 * "Next reminder: today at 6:00 PM for Pharmacology with Amara Okafor." With the API, the
 * candidate's next confirmed session and its soonest reminder still to come, in their saved
 * time zone; nothing while sessions load, if they fail, or with no session ahead. The
 * built-in sample keeps its own session.
 */
function NextReminderLine({ reminderTimes }: { reminderTimes: readonly number[] }) {
  const t = useTranslations('Notifications.Preferences');
  const isLive = isLiveProfile();
  const sessions = useQuery({ ...sessionsOverviewOptions(), enabled: isLive });
  const timeZone = useSavedTimezone();
  const now = new Date();
  let text: string | null = null;
  if (!isLive) {
    const next = nextReminder(reminderTimes, now);
    text = next
      ? t('nextReminder', {
          day: 'today',
          date: '',
          time: formatClock(next),
          session: t('sampleSession'),
          partner: SAMPLE_SESSION.partner,
        })
      : null;
  } else if (sessions.data) {
    const next = nextSessionReminder(sessions.data.upcoming, reminderTimes, now);
    text = next
      ? t('nextReminder', {
          ...reminderDay(next.at, now, timeZone),
          time: formatClockAt(next.at, timeZone),
          session: next.title,
          partner: next.partner,
        })
      : null;
  }
  if (!text) return null;
  return <p className="px-1 text-caption text-fg-secondary">{text}</p>;
}

/**
 * "HH:mm" of the next reminder before today's sample session, from the minutes before it
 * the person kept, or null if none is left today.
 */
export function nextReminder(reminderTimes: readonly number[], now: Date): string | null {
  const [hours, minutes] = SAMPLE_SESSION.time.split(':').map(Number);
  const session = new Date(now);
  session.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  const upcoming = reminderTimes
    .map((before) => new Date(session.getTime() - before * 60_000))
    .filter((at) => at > now && at.toDateString() === now.toDateString())
    .sort((a, b) => a.getTime() - b.getTime())[0];
  if (!upcoming) return null;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(upcoming.getHours())}:${pad(upcoming.getMinutes())}`;
}

const noop = () => undefined;

/** Phones: a channel this kind is never sent on ("Email · Never sent by email"). */
function NeverSent({ title, line }: { title: string; line: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-body-md font-medium text-fg">{title}</p>
      <p className="text-caption text-fg-secondary">{line}</p>
    </div>
  );
}

/** An empty cell for a channel this kind is never sent on, named for screen readers. */
function NotSent({ label }: { label: string }) {
  return (
    <span className="flex justify-center">
      <span className="sr-only">{label}</span>
    </span>
  );
}

function Always({ label }: { label: string }) {
  return (
    <span className="flex items-center justify-center gap-1 text-caption text-fg-secondary">
      <ShellIcon name="check" size={12} className="text-icon" />
      {label}
    </span>
  );
}

/** A bare switch for a table cell, named by its row and column. */
function ChannelSwitch({
  label,
  checked,
  onChange,
  disabled = false,
  isMuted = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Saved, but not working yet (push is off in this browser). */
  isMuted?: boolean;
}) {
  return (
    <span className="flex justify-center">
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative grid h-11 w-12 shrink-0 cursor-pointer place-items-center rounded-full',
          'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'relative h-6 w-10 rounded-full transition-[background-color,opacity] duration-160 ease-out',
            checked ? 'bg-action-primary' : 'bg-line-strong',
            isMuted && 'opacity-40',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-elevation-xs transition-transform duration-160 ease-out motion-reduce:transition-none',
              checked && 'translate-x-4',
            )}
          />
        </span>
      </button>
    </span>
  );
}
