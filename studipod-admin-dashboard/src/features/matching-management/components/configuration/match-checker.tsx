'use client';

import { ArrowLeftRight, CircleCheck, CircleX, Search, X } from 'lucide-react';
import { useId, useState } from 'react';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { cn } from '@/lib/utils';

import type { CandidateOption, CheckResult, MatchingSettings } from '../../api/contract';
import { useCandidateSearch, useMatchCheck } from '../../api/queries';
import { FACTOR_LABELS, RATING_LABELS, RATING_TONES, referenceOf } from '../../lib/rules';
import { Meter, SettingsCard, enter } from '../matching-ui';

const SEARCH_DELAY_MS = 250;

/**
 * Match checker: pick two candidates and see their score, factor by factor,
 * and whether each appears in the other's Discover (and why not). Uses the
 * unsaved rules when they are valid, so changes can be tried before saving.
 */
export function MatchChecker({
  draft,
  hasChanges,
  isDraftValid,
  index,
}: {
  draft: MatchingSettings;
  hasChanges: boolean;
  isDraftValid: boolean;
  index: number;
}) {
  const [first, setFirst] = useState<CandidateOption | null>(null);
  const [second, setSecond] = useState<CandidateOption | null>(null);
  const [checkedWith, setCheckedWith] = useState<string | null>(null);
  const check = useMatchCheck();
  const usesDraft = hasChanges && isDraftValid;
  const rulesKey = JSON.stringify(usesDraft ? draft : null);
  const isStale = check.data !== undefined && checkedWith !== null && checkedWith !== rulesKey;
  const canCheck = first !== null && second !== null && first.id !== second.id;

  const runCheck = () => {
    if (!first || !second) return;
    setCheckedWith(rulesKey);
    check.mutate({
      firstUserId: first.id,
      secondUserId: second.id,
      ...(usesDraft ? { settings: draft } : {}),
    });
  };

  const clearResult = () => {
    check.reset();
    setCheckedWith(null);
  };

  return (
    <SettingsCard
      index={index}
      title="Match checker"
      subtitle="Answer “why can’t I find them?” Pick two candidates to see their score and whether they see each other."
    >
      <div className="flex flex-col gap-3">
        <CandidatePicker
          label="First candidate"
          value={first}
          excludeId={second?.id}
          onChange={(next) => {
            setFirst(next);
            clearResult();
          }}
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              setFirst(second);
              setSecond(first);
              clearResult();
            }}
            disabled={!first && !second}
            aria-label="Swap the two candidates"
            className="grid size-8 place-items-center rounded-full border border-line bg-surface text-icon transition-[transform,background-color] duration-200 ease-ui-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-95 disabled:opacity-50"
          >
            <ArrowLeftRight aria-hidden className="size-4 rotate-90" />
          </button>
        </div>
        <CandidatePicker
          label="Second candidate"
          value={second}
          excludeId={first?.id}
          onChange={(next) => {
            setSecond(next);
            clearResult();
          }}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Button
          onClick={runCheck}
          disabled={!canCheck}
          isLoading={check.isPending}
          loadingLabel="Checking…"
          className="w-full"
        >
          {isStale ? 'Check again with these rules' : 'Check match'}
        </Button>
        <p className="text-caption text-fg-secondary" aria-live="polite">
          {hasChanges && !isDraftValid
            ? 'Your changes have problems, so the check uses the saved rules.'
            : usesDraft
              ? 'Uses your unsaved changes. Nothing is saved by checking.'
              : 'Uses the saved rules.'}
        </p>
      </div>

      {check.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg p-3 text-body-sm text-danger-fg">
          We couldn’t check this pair. Try again.
          {referenceOf(check.error) ? ` Reference ${referenceOf(check.error)}.` : ''}
        </p>
      ) : null}
      {check.data ? <CheckOutcome result={check.data} isStale={isStale} /> : null}
    </SettingsCard>
  );
}

function CandidatePicker({
  label,
  value,
  onChange,
  excludeId,
}: {
  label: string;
  value: CandidateOption | null;
  onChange: (value: CandidateOption | null) => void;
  excludeId?: string;
}) {
  const id = useId();
  const [term, setTerm] = useState('');
  const settled = useDebouncedValue(term, SEARCH_DELAY_MS);
  const search = useCandidateSearch(settled);
  const results = (search.data ?? []).filter((option) => option.id !== excludeId);

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-caption font-medium text-fg-secondary">{label}</p>
        <div className="flex animate-in items-center gap-3 rounded-lg border border-line bg-canvas p-3 animation-duration-200 fade-in-0">
          <Avatar initials={value.initials} />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="truncate text-body-sm font-medium text-fg">{value.name}</p>
            <p className="truncate text-caption text-fg-secondary">
              {[value.profession, value.country].filter(Boolean).join(' · ') || value.maskedEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setTerm('');
            }}
            aria-label={`Remove ${value.name}`}
            className="grid size-8 shrink-0 place-items-center rounded-md text-icon hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  const isTyping = term.trim().length >= 2;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-caption font-medium text-fg-secondary">
        {label}
      </label>
      <div className="flex h-10 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 transition-[border-color,box-shadow] focus-within:border-focus focus-within:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]">
        <Search aria-hidden className="size-4 shrink-0 text-icon" />
        <input
          id={id}
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search by name or email"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      {isTyping ? (
        <div className="animate-in overflow-hidden rounded-lg border border-line bg-surface shadow-elevation-sm animation-duration-150 fade-in-0 slide-in-from-top-1">
          {search.isPending || (search.isFetching && settled !== term) ? (
            <div className="flex flex-col gap-2 p-3">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          ) : search.isError ? (
            <p className="p-3 text-body-sm text-danger-fg">
              We couldn’t search candidates. Try again.
            </p>
          ) : results.length === 0 ? (
            <p className="p-3 text-body-sm text-fg-secondary">
              No candidates match “{term.trim()}”.
            </p>
          ) : (
            <ul aria-label={`${label} results`} className="max-h-56 overflow-y-auto py-1">
              {results.map((option) => (
                <li key={option.id}>
                  <button
                    type="button"
                    onClick={() => onChange(option)}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none"
                  >
                    <Avatar initials={option.initials} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-body-sm font-medium text-fg">
                        {option.name}
                      </span>
                      <span className="truncate text-caption text-fg-secondary">
                        {option.maskedEmail}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

const firstName = (name: string) => name.split(' ')[0] ?? name;

function CheckOutcome({ result, isStale }: { result: CheckResult; isStale: boolean }) {
  const motion = enter(0);
  const shared = result.sharedExams.map((exam) => exam.name).join(', ');
  return (
    <div
      style={motion.style}
      className={cn(
        'flex flex-col gap-4 border-t border-line pt-4 transition-opacity',
        motion.className,
        isStale && 'opacity-60',
      )}
    >
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-caption text-fg-secondary">
            {shared ? `Shared exam: ${shared}` : 'No exam in common'}
          </p>
          <p className="text-h2 font-bold tracking-[-0.24px] text-fg tabular-nums">
            {result.percent}%
          </p>
        </div>
        <Badge tone={RATING_TONES[result.rating]}>{RATING_LABELS[result.rating]}</Badge>
      </div>

      <ul aria-label="Score by factor" className="flex flex-col gap-3">
        {result.factors.map((factor) => (
          <li key={factor.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-body-sm font-medium text-fg">
                {FACTOR_LABELS[factor.key].label}
              </span>
              <span className="text-caption text-fg-secondary tabular-nums">
                {factor.score} × {factor.weight}% ={' '}
                <span className="font-semibold text-fg">
                  {factor.contribution.toLocaleString('en-GB', { maximumFractionDigits: 1 })}
                </span>
              </span>
            </div>
            <Meter value={factor.score / 100} tone={factor.score >= 60 ? 'brand' : 'muted'} />
            <p className="text-caption text-fg-secondary">{factor.detail}</p>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2">
        <Verdict
          title={`${firstName(result.first.name)} sees ${firstName(result.second.name)} in Discover`}
          verdict={result.firstSeesSecond}
        />
        <Verdict
          title={`${firstName(result.second.name)} sees ${firstName(result.first.name)} in Discover`}
          verdict={result.secondSeesFirst}
        />
      </div>
      {isStale ? (
        <p className="text-caption text-fg-secondary">The rules changed since this check.</p>
      ) : null}
    </div>
  );
}

function Verdict({ title, verdict }: { title: string; verdict: CheckResult['firstSeesSecond'] }) {
  const Icon = verdict.visible ? CircleCheck : CircleX;
  return (
    <div
      className={cn(
        'flex gap-2.5 rounded-lg p-3',
        verdict.visible ? 'bg-success-bg' : 'bg-danger-bg',
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          'mt-0.5 size-4 shrink-0',
          verdict.visible ? 'text-success-fg' : 'text-danger-fg',
        )}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p
          className={cn(
            'text-body-sm font-medium',
            verdict.visible ? 'text-success-fg' : 'text-danger-fg',
          )}
        >
          {verdict.visible ? title : title.replace(' sees ', ' doesn’t see ')}
        </p>
        {verdict.reasons.length > 0 ? (
          <ul className="list-disc pl-4 text-caption text-fg">
            {verdict.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
