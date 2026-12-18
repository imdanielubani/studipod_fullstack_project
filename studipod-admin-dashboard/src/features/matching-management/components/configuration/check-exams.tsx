'use client';

import { ArrowLeftRight, Check } from 'lucide-react';

import { CollapsibleList } from '@/components/shared/collapsible-list';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import type {
  CategorisedExam,
  CheckResult,
  MatchKind,
  PrimaryFor,
  SharedExam,
} from '../../api/contract';

const MATCH_KIND_BADGES: Record<MatchKind, { label: string; tone: BadgeTone }> = {
  exact: { label: 'Same exam', tone: 'success' },
  category: { label: 'Related exam', tone: 'info' },
};

/** The backend sends at most this many related pairs. */
export const RELATED_PAIRS_CAP = 50;

const findExam = (exams: readonly CategorisedExam[], id: string | null) =>
  id ? exams.find((exam) => exam.id === id) : undefined;

/** The matched exam first, so it stays visible when the list is collapsed. */
function matchedFirst(exams: readonly CategorisedExam[], id: string | null) {
  const matched = findExam(exams, id);
  return matched ? [matched, ...exams.filter((exam) => exam.id !== id)] : exams;
}

/** One line on how the pair matches: the same exam, a related exam or neither. */
export function MatchSummary({ result }: { result: CheckResult }) {
  const { matchKind } = result;
  if (!matchKind) {
    return <p className="text-caption text-fg-secondary">No exam or related exam in common</p>;
  }
  const badge = MATCH_KIND_BADGES[matchKind];
  const firstExam = findExam(result.first.exams, result.examId);
  const secondExam = findExam(result.second.exams, result.secondExamId);
  const extraShared = Math.max(result.sharedCount - 1, 0);
  const text =
    matchKind === 'exact'
      ? `Matched on ${firstExam?.name ?? result.sharedExams[0]?.name ?? 'a shared exam'}${
          extraShared > 0 ? `, and ${extraShared} more shared` : ''
        }`
      : `${firstExam?.name ?? 'Their exam'} and ${secondExam?.name ?? 'a related exam'}${
          (secondExam?.category ?? firstExam?.category)
            ? `, both ${secondExam?.category ?? firstExam?.category}`
            : ''
        }`;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <Badge tone={badge.tone}>{badge.label}</Badge>
      <p className="min-w-0 text-caption break-words text-fg-secondary">{text}</p>
    </div>
  );
}

function ExamChip({ exam, isMatched }: { exam: CategorisedExam; isMatched: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-caption',
        isMatched ? 'border-brand bg-brand-soft text-link' : 'border-line bg-canvas text-fg',
      )}
    >
      {isMatched ? <Check aria-hidden className="size-3.5 shrink-0" /> : null}
      <span className="min-w-0 truncate font-medium">{exam.name}</span>
      {exam.category ? (
        <span className={cn('truncate', isMatched ? 'text-link' : 'text-fg-tertiary')}>
          · {exam.category}
        </span>
      ) : null}
      {isMatched ? <span className="sr-only">(matched)</span> : null}
    </span>
  );
}

function PersonExams({
  name,
  exams,
  matchedId,
}: {
  name: string;
  exams: readonly CategorisedExam[];
  matchedId: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-caption font-medium text-fg-secondary">
        {name}’s exams ({exams.length.toLocaleString('en-GB')})
      </p>
      {exams.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">No exams yet</p>
      ) : (
        <CollapsibleList
          items={matchedFirst(exams, matchedId)}
          itemKey={(exam) => exam.id}
          label={`${name}’s exams`}
          layout="wrap"
          itemClassName="max-w-full"
          renderItem={(exam) => <ExamChip exam={exam} isMatched={exam.id === matchedId} />}
        />
      )}
    </div>
  );
}

/** A shared exam, with a "Primary for Sarah Okafor" badge for each person it is primary for. */
function SharedExamChip({
  exam,
  isMatched,
  names,
}: {
  exam: SharedExam;
  isMatched: boolean;
  names: Record<PrimaryFor, string>;
}) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
      <ExamChip exam={{ ...exam, category: null }} isMatched={isMatched} />
      {exam.primaryFor.map((who) => (
        <Badge
          key={who}
          tone="brand"
          className="max-w-full whitespace-normal motion-safe:animate-in motion-safe:animation-duration-200 motion-safe:slide-in-from-bottom-1"
        >
          Primary for {names[who]}
        </Badge>
      ))}
    </span>
  );
}

/**
 * Exams behind the match: every exam they share (marking whose primary exam each is),
 * related pairs in the same category, and
 * each person's exams (up to 1,000 each, so long lists collapse and open 50 at a time).
 */
export function ExamComparison({ result }: { result: CheckResult }) {
  const { first, second, relatedExams, sharedExams, sharedCount } = result;
  const names = { first: first.name, second: second.name };
  return (
    <section aria-label="Exams" className="flex flex-col gap-4 rounded-lg bg-canvas p-3 md:p-4">
      {sharedExams.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption font-medium text-fg-secondary">
            Shared exams ({sharedCount.toLocaleString('en-GB')})
          </p>
          <CollapsibleList
            items={sharedExams}
            itemKey={(exam) => exam.id}
            label="Shared exams"
            layout="wrap"
            itemClassName="max-w-full"
            renderItem={(exam) => (
              <SharedExamChip exam={exam} isMatched={exam.id === result.examId} names={names} />
            )}
          />
        </div>
      ) : null}

      {relatedExams.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption font-medium text-fg-secondary">
            Related exams in the same category ({relatedExams.length.toLocaleString('en-GB')})
          </p>
          <CollapsibleList
            items={relatedExams}
            itemKey={(pair) => `${pair.first.id}:${pair.second.id}`}
            label="Related exams"
            renderItem={(pair) => (
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-body-sm text-fg">
                <span className="min-w-0 font-medium break-words">{pair.first.name}</span>
                <ArrowLeftRight
                  aria-label="related to"
                  role="img"
                  className="size-3.5 shrink-0 text-icon"
                />
                <span className="min-w-0 font-medium break-words">{pair.second.name}</span>
                <span className="text-caption text-fg-secondary">{pair.category}</span>
              </div>
            )}
          />
          {relatedExams.length >= RELATED_PAIRS_CAP ? (
            <p className="text-caption text-fg-secondary">
              Only the first {RELATED_PAIRS_CAP} related pairs are listed.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <PersonExams name={first.name} exams={first.exams} matchedId={result.examId} />
        <PersonExams name={second.name} exams={second.exams} matchedId={result.secondExamId} />
      </div>
    </section>
  );
}
