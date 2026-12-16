'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { cn } from '@/lib/utilities/cn';

export const RATINGS = [1, 2, 3, 4, 5] as const;
export type Rating = (typeof RATINGS)[number];

/** "Poor" to "Excellent" for a rating. */
export function useRatingLabel(): (rating: number) => string {
  const t = useTranslations('Feedback.rating.labels');
  return (rating) => {
    switch (rating) {
      case 1:
        return t('1');
      case 2:
        return t('2');
      case 3:
        return t('3');
      case 4:
        return t('4');
      default:
        return t('5');
    }
  };
}

/** A five-point star, filled or outlined. Decorative: the control around it is named. */
export function StarIcon({
  isFilled,
  size,
  className,
}: {
  isFilled: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
      fill={isFilled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinejoin="round"
    >
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
    </svg>
  );
}

/** Small read-only stars ("You rated 4 of 5" for screen readers comes from the caller). */
export function RatingStars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span aria-hidden className="inline-flex items-center gap-0.5">
      {RATINGS.map((value) => (
        <StarIcon
          key={value}
          size={size}
          isFilled={value <= rating}
          className={value <= rating ? 'text-warning' : 'text-line-strong'}
        />
      ))}
    </span>
  );
}

type StarRatingInputProps = {
  value: Rating | null;
  onChange: (rating: Rating) => void;
  error: string | null;
};

/**
 * The overall rating (required): five native radios drawn as stars, so arrow keys move
 * between them and screen readers hear "4 stars, Very good". Hovering previews a rating;
 * the chosen star pops (no movement with reduced motion).
 */
export function StarRatingInput({ value, onChange, error }: StarRatingInputProps) {
  const t = useTranslations('Feedback.rating');
  const labelOf = useRatingLabel();
  const name = useId();
  const legendId = useId();
  const errorId = useId();
  const [preview, setPreview] = useState<Rating | null>(null);
  const shown = preview ?? value;

  return (
    <fieldset
      data-field="rating"
      aria-labelledby={legendId}
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
      aria-required
      className="flex flex-col gap-3"
    >
      <legend id={legendId} className="mb-3 text-body-lg font-semibold text-fg">
        {t('legend')}
      </legend>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1" onMouseLeave={() => setPreview(null)}>
          {RATINGS.map((rating) => {
            const isOn = shown !== null && rating <= shown;
            return (
              <label
                key={rating}
                onMouseEnter={() => setPreview(rating)}
                className={cn(
                  'relative grid size-11 cursor-pointer place-items-center rounded-md',
                  'has-focus-visible:shadow-focus',
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={rating}
                  checked={value === rating}
                  onChange={() => onChange(rating)}
                  aria-label={t('star', { count: rating, label: labelOf(rating) })}
                  className="peer absolute inset-0 cursor-pointer opacity-0"
                />
                <StarIcon
                  isFilled={isOn}
                  className={cn(
                    'size-8 transition-[color,transform] duration-150 ease-out',
                    isOn ? 'text-warning' : 'text-line-strong',
                    value === rating && 'animate-pop',
                    'peer-active:scale-90 motion-reduce:peer-active:scale-100',
                  )}
                />
              </label>
            );
          })}
        </div>
        <p
          aria-live="polite"
          className={cn(
            'min-w-[96px] text-body-md',
            shown ? 'font-medium text-fg' : 'text-fg-tertiary',
          )}
        >
          {shown ? labelOf(shown) : t('none')}
        </p>
      </div>
      {error ? <FieldMessage id={errorId}>{error}</FieldMessage> : null}
    </fieldset>
  );
}
