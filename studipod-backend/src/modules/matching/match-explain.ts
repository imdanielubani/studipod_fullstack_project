import { POOL_LIMIT, type CandidateAnswers } from './matching-pool.service';
import type { MatchingSettings } from './matching.constants';
import {
  examIdsOf,
  ratingFor,
  scoreMatch,
  sharedExamIds,
  type MatchResult,
  type ScoreContext,
} from './match-score';

// Why one candidate does or doesn't see another in Find partners › Discover with nothing
// filtered, check by check, in the order Discover applies them. Pure: the CLI
// (src/cli/matching-explain.ts) reads the facts from the database and prints the lines.

/** A candidate as the checks need them. */
export interface ExplainPerson {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  /** UserStatus: ACTIVE, SUSPENDED, BLOCKED, DEACTIVATED. */
  readonly status: string;
  readonly emailVerified: boolean;
  readonly onboardingFinished: boolean;
  readonly answers: CandidateAnswers;
  /** Exams typed in onboarding that aren't in the catalogue yet ("Request it"). */
  readonly requestedExams: readonly string[];
}

/** How the two stand, from the viewer's side. */
export interface PairFacts {
  readonly viewerBlockedOther: boolean;
  readonly otherBlockedViewer: boolean;
  readonly partnersSince: Date | null;
  /** Their latest connection request either way, if any. Notes are never read. */
  readonly latestRequest: {
    readonly sentByViewer: boolean;
    readonly status: string;
    readonly expiresAt: Date;
  } | null;
  /** Whether Discover's pool query (the newest POOL_LIMIT on the viewer's exams) returns them. */
  readonly inPool: boolean | null;
}

export interface ExplainInput {
  readonly viewerEmail: string;
  readonly otherEmail: string;
  readonly viewer: ExplainPerson | null;
  readonly other: ExplainPerson | null;
  readonly facts: PairFacts | null;
  readonly settings: MatchingSettings;
  readonly scoring: ScoreContext;
}

export type CheckStatus = 'pass' | 'fail' | 'info';

export interface Check {
  readonly label: string;
  readonly status: CheckStatus;
  readonly detail: string;
}

export interface Explanation {
  readonly title: string;
  readonly checks: readonly Check[];
  readonly score: (MatchResult & { recommended: boolean }) | null;
  /** "visible", or the first reason they are hidden. */
  readonly answer: string;
}

const pass = (label: string, detail: string): Check => ({ label, status: 'pass', detail });
const fail = (label: string, detail: string): Check => ({ label, status: 'fail', detail });
const info = (label: string, detail: string): Check => ({ label, status: 'info', detail });
const yesNo = (value: boolean) => (value ? 'yes' : 'no');

/** Whether `viewer` sees `other` in Discover with nothing filtered, and every check. */
export function explainDirection(input: ExplainInput): Explanation {
  const { viewer, other } = input;
  const title = `Does ${viewer?.name ?? input.viewerEmail} see ${other?.name ?? input.otherEmail}?`;
  const checks: Check[] = [
    exists('Viewer exists', viewer, input.viewerEmail),
    exists('They exist', other, input.otherEmail),
  ];
  if (!viewer || !other || !input.facts) return finish(title, checks, null);
  checks.push(...personChecks(viewer, other), ...pairChecks(viewer, other, input));
  const result = scoreMatch(viewer.answers, other.answers, input.settings.weights, input.scoring);
  const score = result
    ? { ...result, recommended: result.percent >= input.settings.minimumScore }
    : null;
  if (score) checks.push(scoreCheck(score, input));
  return finish(title, checks, score);
}

function exists(label: string, person: ExplainPerson | null, email: string): Check {
  return person ? pass(label, `${person.name} (${email})`) : fail(label, `No candidate ${email}`);
}

/** What the other person's account and answers allow (MatchingPoolService.eligible). */
function personChecks(viewer: ExplainPerson, other: ExplainPerson): Check[] {
  const visibility = other.answers.visibility?.visibility ?? 'same-exam';
  const viewerExams = examIdsOf(viewer.answers);
  return [
    viewerExams.length > 0
      ? pass('Viewer has exams', viewerExams.join(', '))
      : fail('Viewer has exams', requestedNote(viewer, 'Viewer chose no exam from the catalogue')),
    other.status === 'ACTIVE'
      ? pass('Account active', other.status)
      : fail('Account active', `Account is ${other.status}`),
    other.emailVerified
      ? pass('Email verified', 'yes')
      : fail('Email verified', `${other.name} hasn't verified their email`),
    other.onboardingFinished
      ? pass('Onboarding finished', 'yes')
      : fail('Onboarding finished', `${other.name} hasn't finished onboarding`),
    visibility === 'invite-only'
      ? fail('Visibility', `${other.name} chose invite only`)
      : pass('Visibility', visibility),
  ];
}

function pairChecks(viewer: ExplainPerson, other: ExplainPerson, input: ExplainInput): Check[] {
  const facts = input.facts as PairFacts;
  const blocked = facts.viewerBlockedOther || facts.otherBlockedViewer;
  const blockDetail = `viewer blocked them: ${yesNo(facts.viewerBlockedOther)}, they blocked viewer: ${yesNo(facts.otherBlockedViewer)}`;
  return [
    blocked
      ? fail('Not blocked either way', blockDetail)
      : pass('Not blocked either way', blockDetail),
    sharedExamCheck(viewer, other, input.scoring),
    facts.partnersSince
      ? fail(
          'Not partners yet',
          `Already partners since ${day(facts.partnersSince)}: listed in My partners, not Discover`,
        )
      : pass('Not partners yet', 'no active partnership'),
    requestCheck(facts.latestRequest, input.scoring.now),
    poolCheck(facts.inPool),
  ];
}

function sharedExamCheck(
  viewer: ExplainPerson,
  other: ExplainPerson,
  scoring: ScoreContext,
): Check {
  const label = 'Shared exam';
  const shared = sharedExamIds(viewer.answers, other.answers);
  if (shared.length > 0) {
    return pass(label, shared.map((id) => `${scoring.examName(id)} (${id})`).join(', '));
  }
  const theirs = examIdsOf(other.answers);
  const sameName = examIdsOf(viewer.answers).flatMap((mine) =>
    theirs
      .filter((id) => sameText(scoring.examName(id), scoring.examName(mine)))
      .map((id) => `${scoring.examName(mine)} is ${mine} for the viewer but ${id} for them`),
  );
  const describe = (person: ExplainPerson) =>
    examIdsOf(person.answers)
      .map((id) => `${scoring.examName(id)} (${id})`)
      .join(', ') || 'none';
  const lines = [`No exam in common. Viewer: ${describe(viewer)}; them: ${describe(other)}`];
  if (sameName.length > 0) lines.push(`Same name, different exams: ${sameName.join('; ')}`);
  if (other.requestedExams.length > 0) lines.push(requestedNote(other, 'They'));
  return fail(label, lines.join('. '));
}

function requestedNote(person: ExplainPerson, prefix: string): string {
  return person.requestedExams.length > 0
    ? `${prefix}; still waiting for requested exams: ${person.requestedExams.join(', ')}`
    : prefix;
}

function requestCheck(request: PairFacts['latestRequest'], now: Date): Check {
  const label = 'Connection request';
  if (!request) return info(label, 'none');
  const who = request.sentByViewer ? 'sent by the viewer' : 'sent to the viewer';
  if (request.status === 'PENDING' && request.expiresAt > now) {
    const badge = request.sentByViewer ? 'Requested' : 'Respond';
    return info(label, `Pending, ${who}, until ${day(request.expiresAt)}: listed with ${badge}`);
  }
  const state = request.status === 'PENDING' ? 'EXPIRED' : request.status;
  return info(label, `Latest ${state}, ${who}: doesn't hide anyone`);
}

function poolCheck(inPool: boolean | null): Check {
  const label = 'In Discover pool';
  if (inPool === null) return info(label, 'not checked');
  return inPool
    ? pass(label, `among the newest ${POOL_LIMIT} on the viewer's exams`)
    : fail(label, `Not among the newest ${POOL_LIMIT} candidates read for the viewer's exams`);
}

function scoreCheck(score: MatchResult & { recommended: boolean }, input: ExplainInput): Check {
  const { minimumScore, ratings } = input.settings;
  const rating = ratingFor(score.percent, ratings);
  const exam = `${input.scoring.examName(score.examId)} (${score.examId})`;
  const recommended = score.recommended
    ? `recommended (minimum ${minimumScore}%)`
    : `below the ${minimumScore}% minimum: not recommended on Home, still listed in Discover`;
  return info('Score', `${score.percent}% ${rating} on ${exam}, ${recommended}`);
}

function finish(title: string, checks: readonly Check[], score: Explanation['score']): Explanation {
  const failed = checks.find((check) => check.status === 'fail');
  return {
    title,
    checks,
    score,
    answer: failed ? `hidden: ${failed.detail}` : 'visible',
  };
}

const MARKS: Record<CheckStatus, string> = { pass: 'ok  ', fail: 'FAIL', info: 'info' };

/** The explanation as printed lines. */
export function formatExplanation(
  explanation: Explanation,
  weights: MatchingSettings['weights'],
): string[] {
  const lines = [explanation.title];
  for (const check of explanation.checks) {
    lines.push(`  [${MARKS[check.status]}] ${check.label}: ${check.detail}`);
  }
  for (const factor of explanation.score?.factors ?? []) {
    const points = (weights[factor.key] * factor.score) / 100;
    lines.push(
      `         ${factor.key.padEnd(12)} ${String(factor.score).padStart(3)} x ${String(weights[factor.key]).padStart(3)}% = ${points.toFixed(1).padStart(5)}  ${factor.detail}`,
    );
  }
  lines.push(`  Answer: ${explanation.answer}`);
  return lines;
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('en-GB') === b.trim().toLocaleLowerCase('en-GB');
}

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}
