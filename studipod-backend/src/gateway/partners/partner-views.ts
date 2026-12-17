import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import type {
  FactorKey,
  MatchingSettings,
  Rating,
} from '../../modules/matching/matching.constants';
import { reasonsFor, scoreContext, type MatchReason } from '../../modules/matching/match-reasons';
import {
  examSubjects,
  monthLabel,
  ratingFor,
  type MatchAnswers,
  type MatchKind,
  type MatchResult,
} from '../../modules/matching/match-score';
import {
  findableByCategory,
  fullName,
  type CandidateAnswers,
  type PoolMember,
} from '../../modules/matching/matching-pool.service';
import { localTime, utcOffsetHours } from '../../modules/matching/timezones';
import { availabilityOf, type AvailabilityView } from './partner-times';

// What Find partners returns: cards, profiles, requests and partners.

export type Relation = 'none' | 'requested' | 'received' | 'connected';

export interface PersonSummary {
  readonly id: string;
  readonly name: string;
  readonly firstName: string;
  readonly initials: string;
  readonly photoUrl: string | null;
  readonly profession: string;
  readonly city: string;
  /** Hours from UTC now; null when they haven't given a timezone. */
  readonly gmtOffset: number | null;
  readonly match: number;
}

/**
 * Someone's online status as the viewer may see it, worded like Messages: "Online", "Last
 * seen …" (from `lastSeenAt`), or "Offline" when that time isn't known. Hidden (either of
 * them turned off "When you're online or last seen"): `presenceVisible` false, offline and
 * `lastSeenAt` null, and nothing at all is shown, not even "Offline".
 */
export interface PresenceView {
  readonly isOnline: boolean;
  /** When they were last seen (their app last closed), only while offline and visible. */
  readonly lastSeenAt: string | null;
  readonly presenceVisible: boolean;
}

/** One shared exam on a card: `primary` marks the viewer's primary (onboarding) exam. */
export interface SharedExamView {
  readonly id: string;
  readonly name: string;
  readonly primary: boolean;
}

export interface CandidateCardView extends PersonSummary, PresenceView {
  readonly countryCode: string;
  readonly countryLabel: string;
  readonly localTime: string;
  readonly rating: Rating;
  readonly sessions: number;
  readonly joinedAt: string;
  /**
   * The viewer's exam they were matched on: the chosen one, or under "All my exams" the best
   * one. Connection requests name this exam.
   */
  readonly examId: string;
  readonly examName: string;
  /** Exact: they prepare for that exam too. Category: for an exam in the same category. */
  readonly matchKind: MatchKind;
  /** Their exam the match is on: the same as `examId` when exact. */
  readonly theirExamId: string;
  readonly theirExamName: string;
  /** The category (Exam directory) of their exam, or null when it has none. */
  readonly categoryName: string | null;
  /**
   * Every exam both prepare for, in the viewer's order (their primary exam first), whatever
   * exam was chosen; empty for a related (category) match.
   */
  readonly sharedExams: readonly SharedExamView[];
  /** `sharedExams.length`: more shared exams rank higher. */
  readonly sharedCount: number;
  readonly reasons: readonly MatchReason[];
  readonly relation: Relation;
}

/** One exam someone prepares for, as another candidate may see it. */
export interface PersonExamView {
  readonly id: string;
  readonly name: string;
  /** "Sep 2027", or null when they hide their exam date or haven't picked a month. */
  readonly date: string | null;
  /** The viewer prepares for it too. */
  readonly shared: boolean;
  /** Not shared, but in the same category (Exam directory) as one of the viewer's exams. */
  readonly related: boolean;
}

export interface ProfileDetailsView extends CandidateCardView {
  readonly specialty: string;
  readonly educationLevel: string | null;
  readonly languages: readonly string[];
  readonly memberSince: string;
  /** Their exam the match is on (`theirExamId`). */
  readonly exam: { readonly id: string; readonly name: string; readonly date: string | null };
  /**
   * Partners: every exam they prepare for. Anyone else: the exams both share and, when they
   * chose "Everyone on StudiPod", their exams related to the viewer's.
   */
  readonly exams: readonly PersonExamView[];
  readonly about: string | null;
  readonly subjects: readonly string[];
  readonly weakAreas: readonly string[];
  readonly factors: readonly { key: FactorKey; score: number; detail: string }[];
  /** Their study dates (ISO), for older webapps; `availability` has the times. */
  readonly examDays: readonly string[];
  /**
   * "I'm available to study": their study times still ahead, with the real moments, or
   * nothing (`visible` false) when they keep them private.
   */
  readonly availability: AvailabilityView;
  readonly attendance: null;
  readonly replyTime: null;
  readonly connectedSince: string | null;
  readonly sessionsTogether: number;
  readonly requestId: string | null;
}

/** The profile popup, with whether its Message button works. */
export interface CandidateProfileView extends ProfileDetailsView {
  /** A partner, a message request either way, or their setting allows one. */
  readonly canMessage: boolean;
}

export interface PartnerView extends PresenceView {
  readonly id: string;
  readonly name: string;
  readonly firstName: string;
  readonly initials: string;
  readonly photoUrl: string | null;
  readonly profession: string;
  readonly city: string;
  readonly examName: string | null;
  /** Every exam they prepare for, their main one first; `shared` marks the viewer's too. */
  readonly exams: readonly PersonExamView[];
  readonly since: string;
  readonly sessions: number;
}

/** Everything a view needs besides the person: catalogue, rules, clock and photo links. */
export interface ViewContext {
  readonly catalogue: CatalogueSnapshot;
  readonly settings: MatchingSettings;
  readonly now: Date;
  photoUrl(key: string | null): string | null;
}

/** What a card shows that depends on the viewer or on other tables. */
export interface CardStats {
  /** Online, as the viewer may see it (see `visibleOnline`). */
  readonly online: boolean;
  /** Their status as the viewer may see it (`presenceView`); offline and hidden when left out. */
  readonly presence?: PresenceView;
  /** Study sessions they completed. */
  readonly sessions: number;
  /** The viewer's answers, for the exam line of the reasons. */
  readonly mine: MatchAnswers;
}

export function initialsOf(user: { firstName: string; lastName: string }): string {
  return `${user.firstName.trim().charAt(0)}${user.lastName.trim().charAt(0)}`.toUpperCase();
}

export function professionOf(answers: CandidateAnswers, catalogue: CatalogueSnapshot): string {
  const id = answers.profession?.professionId;
  if (!id || answers.visibility?.showProfession === false) return '';
  return catalogue.profession(id)?.label ?? '';
}

/** Their "About you" (Settings › Profile), or null when they haven't written one. */
export function aboutOf(answers: CandidateAnswers): string | null {
  const about = answers.profession?.about;
  return typeof about === 'string' && about.trim() ? about : null;
}

export function cityOf(answers: CandidateAnswers, catalogue: CatalogueSnapshot): string {
  const location = answers.location;
  if (!location) return '';
  const region = catalogue.region(location.homeCountry, location.regionId);
  return region?.name ?? catalogue.countryName(location.homeCountry);
}

/** Hours from UTC now, or null when they have no (known) timezone. Never a made-up GMT+0. */
export function offsetOf(answers: CandidateAnswers, now: Date): number | null {
  const timezone = answers.location?.timezone;
  return timezone ? utcOffsetHours(timezone, now) : null;
}

export function isOnline(
  lastActiveAt: Date | null,
  ctx: Pick<ViewContext, 'now' | 'settings'>,
): boolean {
  if (!lastActiveAt) return false;
  return ctx.now.getTime() - lastActiveAt.getTime() <= ctx.settings.onlineWindowMinutes * 60_000;
}

/**
 * Online as Messages shows it: only between two people who both share their online status
 * ("Show my online status" off hides yours and everyone else's from you). Blocked people never
 * reach Find partners. Hidden means offline, never "online".
 */
export function visibleOnline(
  user: { readonly lastActiveAt: Date | null; readonly showOnlineStatus: boolean },
  viewerShowsOnline: boolean,
  ctx: Pick<ViewContext, 'now' | 'settings'>,
  connected = false,
): boolean {
  return (
    viewerShowsOnline && user.showOnlineStatus && (connected || isOnline(user.lastActiveAt, ctx))
  );
}

/** The person facts `presenceView` reads. */
export interface PresenceUser {
  readonly lastActiveAt: Date | null;
  readonly lastSeenAt?: Date | null;
  readonly showOnlineStatus: boolean;
}

/**
 * Online status as Messages shows it, for Find partners: visible only when both of them
 * share theirs (Settings › Privacy & visibility). Online while their app is connected
 * (`connected`, Messages' presence) or active within the online window; offline otherwise,
 * with when they were last seen (the time Messages shows), or null when it isn't known.
 * Hidden: offline, no time, `presenceVisible` false. Blocked people never reach these lists.
 */
export function presenceView(
  user: PresenceUser,
  viewerShowsOnline: boolean,
  ctx: Pick<ViewContext, 'now' | 'settings'>,
  connected = false,
): PresenceView {
  const presenceVisible = viewerShowsOnline && user.showOnlineStatus;
  const online = visibleOnline(user, viewerShowsOnline, ctx, connected);
  return {
    isOnline: online,
    lastSeenAt: presenceVisible && !online ? (user.lastSeenAt?.toISOString() ?? null) : null,
    presenceVisible,
  };
}

const HIDDEN_PRESENCE: PresenceView = { isOnline: false, lastSeenAt: null, presenceVisible: false };

/** The shared exams, named, the viewer's primary exam marked. */
export function sharedExamsOf(result: MatchResult, ctx: ViewContext): SharedExamView[] {
  return result.sharedExamIds.map((id, index) => ({
    id,
    name: ctx.catalogue.exam(id)?.name ?? id,
    primary: index === 0 && result.primaryShared,
  }));
}

export function personSummary(member: PoolMember, match: number, ctx: ViewContext): PersonSummary {
  const { user, answers } = member;
  return {
    id: user.id,
    name: fullName(user),
    firstName: user.firstName.trim(),
    initials: initialsOf(user),
    photoUrl: ctx.photoUrl(user.photoKey),
    profession: professionOf(answers, ctx.catalogue),
    city: cityOf(answers, ctx.catalogue),
    gmtOffset: offsetOf(answers, ctx.now),
    match,
  };
}

export function cardView(
  member: PoolMember,
  result: MatchResult,
  relation: Relation,
  stats: CardStats,
  ctx: ViewContext,
): CandidateCardView {
  const { user, answers } = member;
  const country = answers.location?.homeCountry ?? '';
  return {
    ...personSummary(member, result.percent, ctx),
    countryCode: country,
    countryLabel: country ? ctx.catalogue.countryName(country) : '',
    localTime: answers.location ? localTime(answers.location.timezone, ctx.now) : '',
    rating: ratingFor(result.percent, ctx.settings.ratings),
    ...(stats.presence ?? HIDDEN_PRESENCE),
    isOnline: stats.online,
    sessions: stats.sessions,
    joinedAt: user.createdAt.toISOString(),
    examId: result.examId,
    examName: ctx.catalogue.exam(result.examId)?.name ?? result.examId,
    matchKind: result.kind,
    theirExamId: result.theirExamId,
    theirExamName: ctx.catalogue.exam(result.theirExamId)?.name ?? result.theirExamId,
    categoryName: ctx.catalogue.examCategory(result.theirExamId)?.name ?? null,
    sharedExams: sharedExamsOf(result, ctx),
    sharedCount: result.sharedExamIds.length,
    reasons: reasonsFor(
      result,
      ctx.settings.weights,
      stats.mine,
      answers,
      scoreContext(ctx.catalogue, ctx.now),
    ),
    relation,
  };
}

export interface ProfileExtras {
  readonly connectedSince: Date | null;
  readonly requestId: string | null;
  /** The viewer's own exam ids, to mark the shared ones. */
  readonly viewerExamIds: readonly string[];
}

/**
 * The exams someone prepares for, their main one first, as the viewer may see them: all of
 * them for a partner (`all`), else the shared ones and, when they chose "Everyone on
 * StudiPod", the ones in a category of the viewer's exams (`related`). Exams the catalogue
 * doesn't know are left out, and the month follows their "Show my exam date" choice.
 */
export function examsOf(
  answers: CandidateAnswers,
  viewerExamIds: readonly string[],
  catalogue: CatalogueSnapshot,
  options: { readonly all: boolean },
): PersonExamView[] {
  const mine = new Set(viewerExamIds);
  const myCategories = new Set(
    viewerExamIds.map((id) => catalogue.examCategory(id)?.id).filter((id) => id !== undefined),
  );
  const showDate = answers.visibility?.showExamDate !== false;
  const showRelated = options.all || findableByCategory(answers);
  return (answers.exam?.exams ?? []).flatMap((choice) => {
    const exam = catalogue.exam(choice.examId);
    const shared = mine.has(choice.examId);
    const category = catalogue.examCategory(choice.examId);
    const related = !shared && category !== null && myCategories.has(category.id);
    if (!exam || !(shared || options.all || (related && showRelated))) return [];
    const date = showDate ? monthLabel(choice.month) : null;
    return [{ id: choice.examId, name: exam.name, date, shared, related }];
  });
}

export function profileView(
  member: PoolMember,
  result: MatchResult,
  relation: Relation,
  extras: ProfileExtras,
  stats: CardStats,
  ctx: ViewContext,
): ProfileDetailsView {
  const { user, answers } = member;
  const { catalogue } = ctx;
  const visibility = answers.visibility;
  const levelId = answers.profession?.educationLevelId;
  const choice = answers.exam?.exams.find((exam) => exam.examId === result.theirExamId);
  const { subjects, weakAreas } = examSubjects(answers, result.theirExamId);
  return {
    ...cardView(member, result, relation, stats, ctx),
    specialty: '',
    educationLevel:
      levelId && visibility?.showEducationLevel !== false
        ? (catalogue.educationLevel(levelId)?.label ?? null)
        : null,
    languages: (answers['study-style']?.languages ?? []).map(
      (code) => catalogue.language(code)?.name ?? code,
    ),
    memberSince: user.createdAt.toISOString(),
    exam: {
      id: result.theirExamId,
      name: catalogue.exam(result.theirExamId)?.name ?? result.theirExamId,
      date: visibility?.showExamDate === false ? null : monthLabel(choice?.month),
    },
    exams: examsOf(answers, extras.viewerExamIds, catalogue, { all: relation === 'connected' }),
    about: aboutOf(answers),
    subjects,
    weakAreas,
    factors: result.factors.map((factor) => ({ ...factor })),
    examDays:
      visibility?.showAvailability === false
        ? []
        : [...new Set((answers['exam-days']?.days ?? []).map((day) => day.date))],
    availability: availabilityOf(answers, ctx.now),
    attendance: null,
    replyTime: null,
    connectedSince: extras.connectedSince?.toISOString() ?? null,
    sessionsTogether: 0,
    requestId: extras.requestId,
  };
}
