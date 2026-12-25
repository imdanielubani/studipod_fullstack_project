'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { HELP_LIMITS, type HelpFeedbackInput } from '@/features/help/api';
import { useHelpFeedback, useSendHelpFeedback } from '@/features/help/hooks/use-help';
import { cn } from '@/lib/utilities/cn';

const TEXTAREA = cn(
  'h-[88px] w-full resize-none rounded-md border border-line bg-subtle px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
  'transition-[border-color,box-shadow,background-color] duration-150 ease-out motion-reduce:transition-none',
  'focus:border-focus focus:bg-surface focus:shadow-focus',
);

/**
 * "Was this helpful?" under an article. The answer is saved at once (and shown before the
 * server confirms); a "No" may add a short comment. The candidate can change their answer.
 */
export function HelpfulPrompt({ slug }: { slug: string }) {
  const t = useTranslations('Help');
  const query = useHelpFeedback(slug);
  const send = useSendHelpFeedback(slug);
  const [isChanging, setIsChanging] = useState(false);
  const [comment, setComment] = useState('');
  const commentId = useId();
  const answer = query.data?.helpful ?? null;
  const savedComment = query.data?.comment ?? null;

  const save = (input: HelpFeedbackInput) => {
    setIsChanging(false);
    send.mutate(input, {
      onError: () =>
        notify.error({
          id: 'help-feedback',
          title: t('feedbackFailedTitle'),
          description: t('feedbackFailedBody'),
          dismissLabel: t('dismiss'),
        }),
    });
  };

  const showChoices = answer === null || isChanging;

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-body-md font-medium text-fg">{t('helpful')}</p>
        {showChoices ? (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={answer === true}
              onClick={() => save({ helpful: true })}
            >
              {t('yes')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={answer === false}
              onClick={() => save({ helpful: false })}
            >
              {t('no')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p role="status" className="animate-enter text-body-sm text-fg-secondary">
              {answer ? t('thanks') : savedComment ? t('commentSent') : t('thanksNo')}
            </p>
            <button
              type="button"
              onClick={() => setIsChanging(true)}
              className="rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {t('changeAnswer')}
            </button>
          </div>
        )}
      </div>
      {!showChoices && answer === false && !savedComment ? (
        <form
          className="flex animate-enter flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (comment.trim()) save({ helpful: false, comment: comment.trim() });
          }}
        >
          <label htmlFor={commentId} className="text-body-sm font-medium text-fg">
            {t('commentLabel')}
          </label>
          <textarea
            id={commentId}
            value={comment}
            maxLength={HELP_LIMITS.feedbackCommentMax}
            onChange={(event) => setComment(event.target.value)}
            placeholder={t('commentPlaceholder')}
            className={TEXTAREA}
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            className="w-fit"
            disabled={!comment.trim() || send.isPending}
          >
            {t('commentSend')}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
