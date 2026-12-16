'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';

import type { FeedbackState } from '../api/contract';
import { dayAndTime } from '../lib/feedback-format';
import { RatingStars, useRatingLabel } from './rating-stars';

/**
 * Feedback already given, read only: the rating, tags, the answer about studying again and
 * the comment, with Edit while the 24 hours last.
 */
export function FeedbackSummary({ state, onEdit }: { state: FeedbackState; onEdit: () => void }) {
  const t = useTranslations('Feedback.given');
  const tTags = useTranslations('Feedback.tags.names');
  const labelOf = useRatingLabel();
  const titleId = useId();
  const given = state.feedback;
  if (!given) return null;
  const at = dayAndTime(given.updatedAt);
  const until = state.editableUntil ? dayAndTime(state.editableUntil) : null;
  const isMany = state.partners.length > 1;
  const firstName = state.partners[0]?.firstName ?? '';
  const studyAgain =
    given.studyAgain === null ? t('skipped') : given.studyAgain ? t('yes') : t('no');

  return (
    <section
      aria-labelledby={titleId}
      className="flex animate-enter flex-col gap-5 rounded-2xl border border-line bg-surface p-4 md:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-h4 font-semibold text-fg">
          {t('title')}
        </h2>
        <p className="text-caption text-fg-tertiary">
          {t('givenOn', { date: at.date, time: at.time })}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <RatingStars rating={given.rating} size={22} />
        <p className="text-body-md font-medium text-fg">
          {t('rated', { rating: given.rating, label: labelOf(given.rating) })}
        </p>
      </div>

      <dl className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <dt className="text-body-sm font-medium text-fg-secondary">{t('tags')}</dt>
          <dd>
            {given.tags.length === 0 ? (
              <span className="text-body-sm text-fg-tertiary">{t('noTags')}</span>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {given.tags.map((tag) => (
                  <li
                    key={tag}
                    className="rounded-full border border-line bg-subtle px-3 py-1 text-body-sm text-fg"
                  >
                    {tTags(tag)}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-2">
          <dt className="text-body-sm font-medium text-fg-secondary">
            {isMany ? t('studyAgainMany') : t('studyAgainOne', { firstName })}
          </dt>
          <dd className="text-body-md text-fg">{studyAgain}</dd>
        </div>
        <div className="flex flex-col gap-2 md:col-span-2">
          <dt className="text-body-sm font-medium text-fg-secondary">{t('comment')}</dt>
          <dd className="text-body-md break-words whitespace-pre-line text-fg">
            {given.comment ?? <span className="text-fg-tertiary">{t('noComment')}</span>}
          </dd>
        </div>
      </dl>

      {given.reported ? (
        <p className="flex items-start gap-2 rounded-xl bg-subtle px-4 py-3 text-body-sm text-fg-secondary">
          <ShellIcon name="check-circle" size={16} className="mt-0.5 text-icon-success" />
          {t('reported')}
        </p>
      ) : null}

      <p className="flex items-start gap-2 text-body-sm text-fg-secondary">
        <ShellIcon name="info" size={16} className="mt-0.5 text-icon-brand" />
        {t('private')}
      </p>

      <div className="flex flex-col gap-3 border-t border-line pt-4 md:flex-row md:items-center md:justify-between">
        <p className="text-body-sm text-fg-secondary">
          {state.canEdit && until
            ? t('editUntil', { date: until.date, time: until.time })
            : t('locked')}
        </p>
        {state.canEdit ? (
          <Button variant="secondary" onClick={onEdit} className="max-md:w-full">
            <ShellIcon name="pencil" size={16} className="mr-2" />
            {t('edit')}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
