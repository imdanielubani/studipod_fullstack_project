'use client';

import { CheckCircle2, CircleAlert } from 'lucide-react';

import { FieldMessage } from '@/components/ui/text-field';
import { cn } from '@/lib/utils';

import { FACTOR_KEYS, type FactorKey, type MatchingSettings } from '../../api/contract';
import { FACTOR_LABELS, weightTotal } from '../../lib/rules';
import { NumberField, SettingsCard } from '../matching-ui';

export type DraftUpdate = (change: (draft: MatchingSettings) => MatchingSettings) => void;

type SectionProps = {
  draft: MatchingSettings;
  update: DraftUpdate;
  errors: Record<string, string>;
  canManage: boolean;
  index: number;
};

/** Each factor's colour in the share bar and next to its slider. */
const FACTOR_COLORS: Record<FactorKey, string> = {
  exam: 'bg-[#2563eb]',
  availability: 'bg-[#0891b2]',
  subjects: 'bg-[#7c3aed]',
  weakAreas: 'bg-[#db2777]',
  profession: 'bg-[#ea580c]',
  timezone: 'bg-[#16a34a]',
};

/** Match score: how much each factor counts, the rating bands and the minimum. */
export function ScoreSection({ draft, update, errors, canManage, index }: SectionProps) {
  const total = weightTotal(draft.weights);
  const isBalanced = total === 100;
  const setWeight = (key: FactorKey, value: number) =>
    update((current) => ({ ...current, weights: { ...current.weights, [key]: value } }));

  return (
    <SettingsCard
      index={index}
      title="Match score"
      subtitle="Every pair who share an exam gets a score from 0 to 99%. Choose how much each factor counts; together they must add up to 100%."
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-body-sm font-medium text-fg">How the score is made</p>
          <p
            aria-live="polite"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption font-semibold tabular-nums transition-colors',
              isBalanced ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg',
            )}
          >
            {isBalanced ? (
              <CheckCircle2 aria-hidden className="size-3.5" />
            ) : (
              <CircleAlert aria-hidden className="size-3.5" />
            )}
            Total {Number.isNaN(total) ? '?' : total}%
          </p>
        </div>
        <div aria-hidden className="flex h-3 w-full overflow-hidden rounded-full bg-subtle">
          {FACTOR_KEYS.map((key) => (
            <span
              key={key}
              className={cn(
                'h-full transition-[width] duration-300 ease-ui-out first:rounded-l-full',
                FACTOR_COLORS[key],
              )}
              style={{ width: `${Math.max(0, draft.weights[key] || 0)}%` }}
            />
          ))}
        </div>
        {errors.weights ? <FieldMessage tone="error">{errors.weights}</FieldMessage> : null}
      </div>

      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
        {FACTOR_KEYS.map((key) => (
          <li
            key={key}
            className="grid grid-cols-[minmax(0,1fr)_96px] items-center gap-x-4 gap-y-2 p-4 md:grid-cols-[minmax(0,1fr)_180px_96px]"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <span
                aria-hidden
                className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', FACTOR_COLORS[key])}
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-body-sm font-medium text-fg">{FACTOR_LABELS[key].label}</p>
                <p className="text-caption text-fg-secondary">{FACTOR_LABELS[key].description}</p>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Number.isNaN(draft.weights[key]) ? 0 : draft.weights[key]}
              disabled={!canManage}
              aria-label={`${FACTOR_LABELS[key].label} weight`}
              aria-valuetext={`${draft.weights[key]}%`}
              onChange={(event) => setWeight(key, Number(event.target.value))}
              className="col-span-2 row-start-2 w-full cursor-pointer [accent-color:var(--sp-action-primary)] disabled:cursor-not-allowed md:col-span-1 md:row-start-auto"
            />
            <NumberField
              label={`${FACTOR_LABELS[key].label} weight`}
              hideLabel
              value={draft.weights[key]}
              onChange={(value) => setWeight(key, value)}
              limits="weight"
              unit="%"
              disabled={!canManage}
              error={errors[`weights.${key}`]}
            />
          </li>
        ))}
      </ul>

      <RatingBands draft={draft} update={update} errors={errors} canManage={canManage} />
    </SettingsCard>
  );
}

const BANDS = [
  { key: 'fair', label: 'Fair', className: 'bg-[#e2e8f0]' },
  { key: 'good', label: 'Good', className: 'bg-[#bfdbfe]' },
  { key: 'veryGood', label: 'Very good', className: 'bg-[#93c5fd]' },
  { key: 'excellent', label: 'Excellent', className: 'bg-[#86efac]' },
] as const;

/** The scale from 0 to 100 with the rating bands and the recommendation minimum marked on it. */
function RatingBands({ draft, update, errors, canManage }: Omit<SectionProps, 'index'>) {
  const { excellent, veryGood, good } = draft.ratings;
  const edges = { fair: 0, good, veryGood, excellent, end: 100 };
  const widths = [
    edges.good - edges.fair,
    edges.veryGood - edges.good,
    edges.excellent - edges.veryGood,
    edges.end - edges.excellent,
  ].map((width) => (Number.isFinite(width) ? Math.max(width, 0) : 0));
  const setRating = (key: keyof MatchingSettings['ratings'], value: number) =>
    update((current) => ({ ...current, ratings: { ...current.ratings, [key]: value } }));
  const minimum = Number.isFinite(draft.minimumScore) ? draft.minimumScore : 0;

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-5">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-body-md font-semibold text-fg">Ratings and minimum</h3>
        <p className="text-body-sm text-fg-secondary">
          Candidates see a rating next to the score. The minimum only limits recommendations (Home
          and the end of onboarding). Discover lists everyone preparing for the same exam, whatever
          their score.
        </p>
      </div>

      <div aria-hidden className="flex flex-col gap-1.5">
        <div className="relative flex h-8 w-full overflow-hidden rounded-md">
          {BANDS.map((band, bandIndex) => (
            <span
              key={band.key}
              className={cn(
                'flex h-full items-center justify-center overflow-hidden text-caption font-medium whitespace-nowrap text-fg transition-[width] duration-300 ease-ui-out',
                band.className,
              )}
              style={{ width: `${widths[bandIndex]}%` }}
            >
              <span className="truncate px-0.5 max-md:hidden">{band.label}</span>
            </span>
          ))}
          <span
            className="absolute top-0 bottom-0 w-0.5 bg-danger transition-[left] duration-300 ease-ui-out"
            style={{ left: `${Math.min(Math.max(minimum, 0), 100)}%` }}
          />
        </div>
        <div className="flex justify-between text-caption text-fg-tertiary tabular-nums">
          <span>0%</span>
          <span className="text-danger-fg">Minimum {minimum}%</span>
          <span>100%</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <NumberField
          label="Excellent from"
          value={excellent}
          onChange={(value) => setRating('excellent', value)}
          limits="rating"
          unit="%"
          disabled={!canManage}
          error={errors['ratings.excellent']}
        />
        <NumberField
          label="Very good from"
          value={veryGood}
          onChange={(value) => setRating('veryGood', value)}
          limits="rating"
          unit="%"
          disabled={!canManage}
          error={errors['ratings.veryGood']}
        />
        <NumberField
          label="Good from"
          value={good}
          onChange={(value) => setRating('good', value)}
          limits="rating"
          unit="%"
          helper="Below this is Fair."
          disabled={!canManage}
          error={errors['ratings.good']}
        />
        <NumberField
          label="Minimum to recommend"
          value={draft.minimumScore}
          onChange={(value) => update((current) => ({ ...current, minimumScore: value }))}
          limits="minimumScore"
          unit="%"
          helper="Lower scores still appear in Discover."
          disabled={!canManage}
          error={errors.minimumScore}
        />
      </div>
      {errors.ratings ? <FieldMessage tone="error">{errors.ratings}</FieldMessage> : null}
    </div>
  );
}
