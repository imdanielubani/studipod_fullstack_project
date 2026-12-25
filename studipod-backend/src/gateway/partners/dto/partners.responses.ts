import { ApiProperty } from '@nestjs/swagger';
import { FACTOR_KEYS, RATINGS, SORT_OPTIONS } from '../../../modules/matching/matching.constants';
import { BLOCK_SOURCES } from '../partners.constants';

// Swagger shapes of the Find partners responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

class OptionDoc {
  @ApiProperty({ example: 'bachelors' }) id!: string;
  @ApiProperty({ example: 'Bachelor’s degree' }) label!: string;
}
class CodeOptionDoc {
  @ApiProperty({ example: 'GB' }) code!: string;
  @ApiProperty({ example: 'United Kingdom' }) label!: string;
}
class ExamOptionDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}
class FilterOptionsDoc {
  @ApiProperty({
    type: [OptionDoc],
    example: [],
    deprecated: true,
    description:
      'Always empty. Partners are found by exam only, so Discover has no education level filter any more; kept so older webapps keep working.',
  })
  educationLevels!: OptionDoc[];
  @ApiProperty({
    type: [CodeOptionDoc],
    description: 'Every catalogue language. Discover’s `facets.languages` narrows it to one exam.',
  })
  languages!: CodeOptionDoc[];
  @ApiProperty({
    type: [CodeOptionDoc],
    description:
      'Home countries of people on the candidate’s exams, and their own. Discover’s `facets.countries` narrows it to one exam.',
  })
  countries!: CodeOptionDoc[];
}
class ViewerDoc {
  @ApiProperty({
    example: true,
    description:
      'The candidate has a timezone. When false the timezone filter is ignored, so the webapp turns it off.',
  })
  hasTimezone!: boolean;
  @ApiProperty({
    example: true,
    description:
      'The candidate picked exam days. When false “Match my schedule” is ignored, so the webapp turns it off.',
  })
  hasSchedule!: boolean;
}
class PartnersRulesDoc {
  @ApiProperty({ example: 6 }) pageSize!: number;
  @ApiProperty({
    enum: SORT_OPTIONS,
    isArray: true,
    example: ['best', 'online', 'sessions', 'newest'],
  })
  sortOptions!: string[];
  @ApiProperty({ example: 2, description: '“Near” timezone means within this many hours.' })
  nearTimezoneHours!: number;
  @ApiProperty({ example: 300 }) noteMaxLength!: number;
  @ApiProperty({ example: 7 }) requestExpiryDays!: number;
}
export class AllowanceDoc {
  @ApiProperty({
    example: 5,
    nullable: true,
    description: 'Requests a week on the candidate’s plan; null: unlimited.',
  })
  limit!: number | null;
  @ApiProperty({ example: 2, description: 'Requests sent since the last reset.' }) used!: number;
  @ApiProperty({ format: 'date-time', example: '2026-12-14T00:00:00.000Z' }) resetsAt!: string;
}
class CountsDoc {
  @ApiProperty({ example: 4 }) partners!: number;
  @ApiProperty({ example: 2, description: 'Requests waiting for this candidate’s answer.' })
  received!: number;
}

export class PartnersOverviewDoc {
  @ApiProperty({ example: true }) emailVerified!: boolean;
  @ApiProperty({ example: 'GB', description: 'Empty when the candidate has none.' })
  homeCountry!: string;
  @ApiProperty({ type: ViewerDoc }) viewer!: ViewerDoc;
  @ApiProperty({ type: [ExamOptionDoc] }) myExams!: ExamOptionDoc[];
  @ApiProperty({ type: FilterOptionsDoc }) options!: FilterOptionsDoc;
  @ApiProperty({ type: PartnersRulesDoc }) rules!: PartnersRulesDoc;
  @ApiProperty({ type: AllowanceDoc }) allowance!: AllowanceDoc;
  @ApiProperty({ type: CountsDoc }) counts!: CountsDoc;
}

class ReasonDoc {
  @ApiProperty({ enum: ['check', 'time'] }) kind!: string;
  @ApiProperty({
    example: 'Same exam: Final FRCA',
    description:
      'Why they match: the strongest exam based factors (exam, subjects, weak areas, timezone), or when they are usually free. Never profession.',
  })
  text!: string;
}

/** One exam both prepare for. */
export class SharedExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
  @ApiProperty({
    example: true,
    description: 'The candidate’s primary exam (their onboarding exam, first in My exams).',
  })
  primary!: boolean;
}

export class PersonSummaryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Okafor' }) name!: string;
  @ApiProperty({ example: 'Sarah' }) firstName!: string;
  @ApiProperty({ example: 'SO' }) initials!: string;
  @ApiProperty({ type: String, nullable: true, example: null }) photoUrl!: string | null;
  @ApiProperty({ example: 'Medical doctor', description: 'Empty when they hide it.' })
  profession!: string;
  @ApiProperty({ example: 'London' }) city!: string;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 0,
    description: 'Hours from UTC now; null when they gave no timezone.',
  })
  gmtOffset!: number | null;
  @ApiProperty({ example: 88, description: 'Match score, 0 to 99.' }) match!: number;
}

export class CandidateCardDoc extends PersonSummaryDoc {
  @ApiProperty({ example: 'GB' }) countryCode!: string;
  @ApiProperty({ example: 'United Kingdom' }) countryLabel!: string;
  @ApiProperty({ example: '19:05', description: 'Empty when they gave no timezone.' })
  localTime!: string;
  @ApiProperty({ enum: RATINGS, example: 'excellent' }) rating!: string;
  @ApiProperty({
    example: false,
    description:
      'Online now as Messages shows it: their app is connected, or they were active within `onlineWindowMinutes`. False when either person hides their online status (Settings › Privacy & visibility).',
  })
  isOnline!: boolean;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-12-16T09:30:00.000Z',
    description:
      'When they were last seen (their app last closed), the time Messages shows as “Last seen …”. Only while offline and visible; null when online, hidden, or never seen (show “Offline”).',
  })
  lastSeenAt!: string | null;
  @ApiProperty({
    example: true,
    description:
      'Whether their online status may be shown at all: false when they or the candidate turned off “When you’re online or last seen”. False: show no dot, no “Offline” and no last seen.',
  })
  presenceVisible!: boolean;
  @ApiProperty({ example: 12, description: 'Study sessions they completed.' })
  sessions!: number;
  @ApiProperty({ format: 'date-time' }) joinedAt!: string;
  @ApiProperty({
    example: 'gb-final-frca',
    description:
      'The candidate’s own exam they were matched on, the one a connection request names: the chosen one, or under “All my exams” the candidate’s primary exam when both prepare for it, else the best scoring shared exam (a shared exam always before a related one). Send it with a connection request.',
  })
  examId!: string;
  @ApiProperty({ example: 'Final FRCA', description: 'That exam’s name.' }) examName!: string;
  @ApiProperty({
    enum: ['exact', 'category'],
    example: 'exact',
    description:
      '`exact`: they prepare for `examId` too. `category`: they prepare for `theirExamId`, another exam in the same category (Exam directory); the exam factor scores 50 (same month) or 35 instead of 80 to 100.',
  })
  matchKind!: 'exact' | 'category';
  @ApiProperty({
    example: 'gb-final-frca',
    description: 'Their exam the match is on: the same as `examId` when `matchKind` is exact.',
  })
  theirExamId!: string;
  @ApiProperty({ example: 'Final FRCA', description: 'That exam’s name.' })
  theirExamName!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Anaesthetics',
    description: 'The category (Exam directory) of their exam; null when it has none.',
  })
  categoryName!: string | null;
  @ApiProperty({
    type: [SharedExamDoc],
    description:
      'Every exam both prepare for, in the order of the candidate’s exams (their primary exam first, marked `primary`), whatever exam was chosen. Anyone sharing at least one is listed. Empty for a related (`category`) match.',
  })
  sharedExams!: SharedExamDoc[];
  @ApiProperty({
    example: 2,
    description:
      'How many exams both prepare for (`sharedExams.length`). Best match and recommendations rank more shared exams first, then a match on the candidate’s primary exam, then the score.',
  })
  sharedCount!: number;
  @ApiProperty({
    type: [ReasonDoc],
    description:
      'The exam line first (“Also preparing for Final FRCA”, “… in Sep 2027” when only that exam is shared and the month is the same too, “Also preparing for Final FRCA and Primary FRCA”, “Also preparing for Final FRCA, Primary FRCA and 2 more” beyond two, or “Preparing for a related exam: Primary FRCA (Anaesthetics)”), then at most one more strong factor, then when they are free (left out when they hide it).',
  })
  reasons!: ReasonDoc[];
  @ApiProperty({ enum: ['none', 'requested', 'received', 'connected'] }) relation!: string;
}

class FacetOptionDoc extends CodeOptionDoc {
  @ApiProperty({
    example: 9,
    description: 'Candidates with this value who pass every other filter (not the search).',
  })
  count!: number;
}
class DiscoverFacetsDoc {
  @ApiProperty({ type: [FacetOptionDoc], description: 'Languages they study in, by name.' })
  languages!: FacetOptionDoc[];
  @ApiProperty({ type: [FacetOptionDoc], description: 'Their home countries, by name.' })
  countries!: FacetOptionDoc[];
}

export class DiscoverPageDoc {
  @ApiProperty({ example: 14, description: 'Everyone matching the filters.' }) total!: number;
  @ApiProperty({ type: [CandidateCardDoc] }) items!: CandidateCardDoc[];
  @ApiProperty({
    type: DiscoverFacetsDoc,
    description:
      'The Language and Country choices for the chosen exam (or all of the candidate’s exams): people passing the schedule and timezone filters, before the language and country filters and the search. Values with no one are left out.',
  })
  facets!: DiscoverFacetsDoc;
}

export class TimeWindowDoc {
  @ApiProperty({ example: '2027-09-14', description: 'The date in their own time zone.' })
  date!: string;
  @ApiProperty({ enum: ['morning', 'afternoon', 'evening'], example: 'evening' }) slot!: string;
  @ApiProperty({ example: '18:00', description: 'Start, HH:mm in their own time zone.' })
  start!: string;
  @ApiProperty({ example: '21:00', description: 'End, HH:mm in their own time zone.' })
  end!: string;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2027-09-14T17:00:00.000Z',
    description:
      'The moment it starts, to show in the reader’s own time zone. Null when they gave no time zone (show `date`, `start` and `end` as they are).',
  })
  startsAt!: string | null;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2027-09-14T20:00:00.000Z',
  })
  endsAt!: string | null;
}

export class SuggestedTimeDoc extends TimeWindowDoc {
  @ApiProperty({
    example: true,
    description:
      '“You’re both free”: the other person’s study times overlap it. Always false when they keep their availability private.',
  })
  bothFree!: boolean;
}

class AvailabilityDoc {
  @ApiProperty({
    example: true,
    description:
      'False when they turned off “When you’re usually free” (Settings › Privacy): show that they keep it private, with no times.',
  })
  visible!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Europe/London',
    description:
      'Their IANA time zone (`start` and `end` are in it); null when hidden or not given.',
  })
  timezone!: string | null;
  @ApiProperty({
    type: [TimeWindowDoc],
    description:
      '“I’m available to study”: their study times still ahead (Availability), soonest first, at most 60. Empty when hidden or none are ahead.',
  })
  windows!: TimeWindowDoc[];
}

export class SuggestableTimesDoc {
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Europe/London',
    description: 'The candidate’s own time zone; null when they gave none.',
  })
  timezone!: string | null;
  @ApiProperty({
    type: [SuggestedTimeDoc],
    description:
      'The candidate’s own study times still ahead, at most 30: the ones the other person is free for too (`bothFree`) first, then soonest first. Empty when they have none: the Connect popup links to Availability.',
  })
  items!: SuggestedTimeDoc[];
}

class FactorDoc {
  @ApiProperty({ enum: FACTOR_KEYS }) key!: string;
  @ApiProperty({ example: 85, description: '0 to 100.' }) score!: number;
  @ApiProperty({ example: '1 hour ahead of you' }) detail!: string;
}
class ProfileExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Sep 2027',
    description: 'Null when they hide it.',
  })
  date!: string | null;
}

export class PersonExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Sep 2027',
    description: 'Null when they hide their exam date or haven’t picked a month.',
  })
  date!: string | null;
  @ApiProperty({ example: true, description: 'The signed-in candidate prepares for it too.' })
  shared!: boolean;
  @ApiProperty({
    example: false,
    description:
      'Not shared, but in the same category (Exam directory) as one of the signed-in candidate’s exams.',
  })
  related!: boolean;
}

export class CandidateProfileDoc extends CandidateCardDoc {
  @ApiProperty({ example: '' }) specialty!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Bachelor’s degree' })
  educationLevel!: string | null;
  @ApiProperty({ type: [String], example: ['English'] }) languages!: string[];
  @ApiProperty({ format: 'date-time' }) memberSince!: string;
  @ApiProperty({
    type: ProfileExamDoc,
    description: 'Their exam the match is on (`theirExamId`).',
  })
  exam!: ProfileExamDoc;
  @ApiProperty({
    type: [PersonExamDoc],
    description:
      'The exams they prepare for, their main one first. For a partner (`relation` connected) every exam, with `shared` marking the ones the candidate prepares for too and `related` the ones in the same category as one of theirs; for anyone else the shared ones and, when they chose “Everyone on StudiPod”, the related ones. Exam months follow their “Show my exam date” choice.',
  })
  exams!: PersonExamDoc[];
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Medical doctor in London. Happy to be the examiner.',
    description:
      'Their "About you" from Settings › Profile: plain text up to 300 characters, line breaks kept (render as text, never as HTML). Null when they haven’t written one.',
  })
  about!: string | null;
  @ApiProperty({ type: [String], example: ['Physiology'] }) subjects!: string[];
  @ApiProperty({ type: [String], example: ['Pharmacology'] }) weakAreas!: string[];
  @ApiProperty({
    type: [FactorDoc],
    description:
      'Why you match, factor by factor: exam, availability, subjects, weakAreas and timezone. Profession is not a factor.',
  })
  factors!: FactorDoc[];
  @ApiProperty({
    type: [String],
    example: ['2027-09-14'],
    description:
      'Their study dates, for older webapps (empty when they keep their availability private). `availability` has the times.',
  })
  examDays!: string[];
  @ApiProperty({
    type: AvailabilityDoc,
    description:
      '“I’m available to study”: when they can study, with the times, as their privacy choice allows.',
  })
  availability!: AvailabilityDoc;
  @ApiProperty({ type: Object, nullable: true, example: null, description: 'Not tracked yet.' })
  attendance!: null;
  @ApiProperty({ type: String, nullable: true, example: null, description: 'Not tracked yet.' })
  replyTime!: null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' }) connectedSince!:
    string | null;
  @ApiProperty({ example: 0 }) sessionsTogether!: number;
  @ApiProperty({ type: String, nullable: true, description: 'The pending request between them.' })
  requestId!: string | null;
  @ApiProperty({
    example: true,
    description:
      'Whether POST /v1/messages/conversations will open a conversation: they are partners, a message request already joins them, or their "Who can message you" allows one.',
  })
  canMessage!: boolean;
}

/** The other person on a request, with their online status as on a Discover card. */
export class RequestPersonDoc extends PersonSummaryDoc {
  @ApiProperty({
    example: false,
    description:
      'Online now as Messages shows it: their app is connected, or they were active within `onlineWindowMinutes`. False when either person hides their online status (Settings › Privacy & visibility).',
  })
  isOnline!: boolean;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-12-16T09:30:00.000Z',
    description:
      'When they were last seen (their app last closed), the time Messages shows as “Last seen …”. Only while offline and visible; null when online, hidden, or never seen (show “Offline”).',
  })
  lastSeenAt!: string | null;
  @ApiProperty({
    example: true,
    description:
      'Whether their online status may be shown at all: false when they or the candidate turned off “When you’re online or last seen”. False: show no dot, no “Offline” and no last seen.',
  })
  presenceVisible!: boolean;
}

export class ReceivedRequestDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Would you like to practise together?' })
  note!: string | null;
  @ApiProperty({ type: RequestPersonDoc }) candidate!: RequestPersonDoc;
  @ApiProperty({
    type: [SuggestedTimeDoc],
    description:
      'Up to 3 times the sender suggested, still ahead (past ones are left out), in the sender’s time zone with the real moments. `bothFree` when the candidate is free then too. Empty when none were suggested.',
  })
  suggestedTimes!: SuggestedTimeDoc[];
}
export class SentRequestDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ type: RequestPersonDoc }) candidate!: RequestPersonDoc;
  @ApiProperty({
    type: [SuggestedTimeDoc],
    description:
      'The times the candidate suggested, still ahead. `bothFree` when the recipient is free then too (false when they keep their availability private).',
  })
  suggestedTimes!: SuggestedTimeDoc[];
}
export class RequestsDoc {
  @ApiProperty({ type: [ReceivedRequestDoc] }) received!: ReceivedRequestDoc[];
  @ApiProperty({ type: [SentRequestDoc] }) sent!: SentRequestDoc[];
}

export class PartnerDoc {
  @ApiProperty({ example: ID, description: 'The partner’s user id.' }) id!: string;
  @ApiProperty({ example: 'Chidi Obi' }) name!: string;
  @ApiProperty({ example: 'Chidi' }) firstName!: string;
  @ApiProperty({ example: 'CO' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) photoUrl!: string | null;
  @ApiProperty({ example: 'Medical doctor' }) profession!: string;
  @ApiProperty({ example: 'Manchester' }) city!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Final FRCA',
    description: 'The exam they connected on (else their main exam).',
  })
  examName!: string | null;
  @ApiProperty({
    type: [PersonExamDoc],
    description:
      'Every exam the partner prepares for, their main one first; `shared` marks the ones the candidate prepares for too. Exam months follow their “Show my exam date” choice.',
  })
  exams!: PersonExamDoc[];
  @ApiProperty({ format: 'date-time' }) since!: string;
  @ApiProperty({ example: 0 }) sessions!: number;
  @ApiProperty({
    example: false,
    description:
      'Online now as Messages shows it: their app is connected, or they were active within `onlineWindowMinutes`. False when either person hides their online status (Settings › Privacy & visibility).',
  })
  isOnline!: boolean;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-12-16T09:30:00.000Z',
    description:
      'When they were last seen (their app last closed), the time Messages shows as “Last seen …”. Only while offline and visible; null when online, hidden, or never seen (show “Offline”).',
  })
  lastSeenAt!: string | null;
  @ApiProperty({
    example: true,
    description:
      'Whether their online status may be shown at all: false when they or the candidate turned off “When you’re online or last seen”. False: show no dot, no “Offline” and no last seen.',
  })
  presenceVisible!: boolean;
}
export class PartnerListDoc {
  @ApiProperty({ type: [PartnerDoc] }) items!: PartnerDoc[];
}

class BlockedDoc {
  @ApiProperty({ example: ID }) userId!: string;
  @ApiProperty({ example: 'Ben Carter' }) name!: string;
  @ApiProperty({ example: 'BC' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) photoUrl!: string | null;
  @ApiProperty({ format: 'date-time' }) blockedAt!: string;
  @ApiProperty({ enum: BLOCK_SOURCES }) source!: string;
}
export class BlockListDoc {
  @ApiProperty({ type: [BlockedDoc] }) items!: BlockedDoc[];
}
