'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { formatClock } from '@/lib/utilities/clock';

import { useBookingRules } from '../../lib/sessions-store';
import { chosenTime, type NewSessionDraft } from './new-session-data';
import { namesOf } from './new-session-parts';

const MESSAGE_MAX_LENGTH = 500;

type ReviewStepProps = {
  draft: NewSessionDraft;
  onChange: (patch: Partial<NewSessionDraft>) => void;
};

/**
 * Step 3, Review: "Check and send". The details in a grey panel, an optional message, the
 * calendar choice and how long the partner has to reply.
 */
export function ReviewStep({ draft, onChange }: ReviewStepProps) {
  const t = useTranslations('Sessions.newSession.review');
  const rules = useBookingRules();
  const tDetails = useTranslations('Sessions.newSession.details');
  const messageId = useId();
  const { people, names, count } = namesOf(draft);
  const time = chosenTime(draft);
  const isNow = draft.type === 'now';

  const visibility = {
    private: tDetails('private'),
    group: tDetails('group'),
    open: tDetails('open'),
  }[draft.visibility];

  const rows = [
    {
      label: t('when'),
      value: isNow
        ? t('nowValue', { minutes: draft.minutes })
        : time
          ? t('whenValue', {
              ...time,
              start: formatClock(time.start),
              end: formatClock(time.end),
              minutes: draft.minutes,
            })
          : '',
    },
    {
      label: t('with'),
      value: people
        .map((person) =>
          t('withValue', { name: person.name, profession: person.profession, city: person.city }),
        )
        .join('\n'),
    },
    { label: t('exam'), value: draft.exam },
    { label: t('subject'), value: draft.subject ?? '' },
    { label: t('visibility'), value: visibility },
  ];

  return (
    <div className="flex enter-stagger flex-col gap-5">
      <h2 className="text-h3 font-semibold text-fg">{t('title')}</h2>
      <dl className="flex flex-col gap-3 rounded-lg bg-subtle p-4 md:gap-2.5">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
            <dt className="shrink-0 text-body-sm text-fg-secondary sm:w-[132px]">{row.label}</dt>
            <dd className="min-w-0 text-body-sm font-medium break-words whitespace-pre-line text-fg">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-2">
        <label htmlFor={messageId} className="text-body-md font-medium text-fg">
          {t('message', { names })}
        </label>
        <textarea
          id={messageId}
          rows={3}
          maxLength={MESSAGE_MAX_LENGTH}
          value={draft.message}
          placeholder={t('messagePlaceholder')}
          onChange={(event) => onChange({ message: event.target.value })}
          className="min-h-24 w-full resize-y rounded-md border border-line bg-subtle px-4 py-3 text-body-md text-fg transition-[border-color,box-shadow,background-color] duration-150 ease-out outline-none placeholder:text-fg-tertiary focus:border-focus focus:bg-surface focus:shadow-focus"
        />
      </div>

      {isNow ? null : (
        <Checkbox
          checked={draft.addToCalendar}
          onChange={(event) => onChange({ addToCalendar: event.target.checked })}
          label={t('calendar', { names, count })}
          labelClassName="text-body-md text-fg"
        />
      )}

      <p className="text-caption text-fg-tertiary">
        {isNow
          ? t('expiryNow', { names, count })
          : t('expiry', { names, count, days: rules.requestExpiryDays })}
      </p>
    </div>
  );
}
