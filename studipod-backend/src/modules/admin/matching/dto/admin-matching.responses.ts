import { ApiProperty } from '@nestjs/swagger';
import { FACTOR_KEYS, RATINGS } from '../../../matching/matching.constants';
import { ACTIVITY_PERIODS, REQUEST_STATUSES } from '../admin-matching.constants';
import { MatchingSettingsDto } from './admin-matching.dto';

// Swagger shapes of the Matching responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

class NamedDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Okafor' }) name!: string;
}
class ExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}

export class MatchingSettingsViewDoc {
  @ApiProperty({ type: MatchingSettingsDto, description: 'The rules in force.' })
  settings!: MatchingSettingsDto;
  @ApiProperty({ type: MatchingSettingsDto, description: 'The defaults, for “Reset to defaults”.' })
  defaults!: MatchingSettingsDto;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) updatedAt!: string | null;
  @ApiProperty({ type: NamedDoc, nullable: true }) updatedBy!: NamedDoc | null;
}

class CheckExamDoc extends ExamDoc {
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Anaesthetics',
    description: 'The exam’s category in the Exam directory; null when it has none.',
  })
  category!: string | null;
}
class SharedExamDoc extends ExamDoc {
  @ApiProperty({
    enum: ['first', 'second'],
    isArray: true,
    example: ['first'],
    description:
      'Whose primary exam (the onboarding exam, first in their list) this is: `first`, `second`, both or neither (empty).',
  })
  primaryFor!: ('first' | 'second')[];
}
class RelatedExamPairDoc {
  @ApiProperty({ type: ExamDoc, description: 'The first person’s exam.' }) first!: ExamDoc;
  @ApiProperty({ type: ExamDoc, description: 'The second person’s exam.' }) second!: ExamDoc;
  @ApiProperty({ example: 'Anaesthetics', description: 'The category both are in.' })
  category!: string;
}

class CheckPersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Okafor' }) name!: string;
  @ApiProperty({ example: 's•••@g•••.com', description: 'Masked.' }) email!: string;
  @ApiProperty({ enum: ['active', 'suspended', 'blocked', 'deactivated'] }) status!: string;
  @ApiProperty({
    type: [CheckExamDoc],
    description: 'Every exam they prepare for (up to 1000), main one first.',
  })
  exams!: CheckExamDoc[];
  @ApiProperty({ enum: ['same-exam', 'everyone', 'invite-only'], nullable: true }) visibility!:
    string | null;
  @ApiProperty({ example: true }) onboardingFinished!: boolean;
}
class CheckFactorDoc {
  @ApiProperty({ enum: FACTOR_KEYS }) key!: string;
  @ApiProperty({ example: 25 }) weight!: number;
  @ApiProperty({ example: 70, description: '0 to 100.' }) score!: number;
  @ApiProperty({ example: 17.5, description: 'Points this factor adds to the score.' })
  contribution!: number;
  @ApiProperty({
    example: 'Same exam: Final FRCA, and 2 more shared exams',
    description:
      'Why this factor scored as it did, worded as in Discover. The exam factor names the exam the score is on and counts the other shared exams.',
  })
  detail!: string;
}
class SeesDoc {
  @ApiProperty({ example: false }) visible!: boolean;
  @ApiProperty({
    type: [String],
    example: ['They chose invite only'],
    description:
      'Why not, for example “No exam or related exam in common” or “Only shown to their own exam (related exam, not shared)”.',
  })
  reasons!: string[];
}
export class MatchCheckDoc {
  @ApiProperty({ type: CheckPersonDoc }) first!: CheckPersonDoc;
  @ApiProperty({ type: CheckPersonDoc }) second!: CheckPersonDoc;
  @ApiProperty({
    type: [SharedExamDoc],
    description:
      'Every exam both prepare for, in the first person’s order (their primary exam first), each marking whose primary exam it is. The same list Discover ranks and words cards with.',
  })
  sharedExams!: SharedExamDoc[];
  @ApiProperty({
    example: 3,
    description:
      'How many exams they share (the length of `sharedExams`). More shared exams rank first in Discover and add to the exam factor.',
  })
  sharedCount!: number;
  @ApiProperty({
    type: [RelatedExamPairDoc],
    description:
      'Exams of theirs in the same category that are not shared (first’s, second’s), whatever their visibility; at most 50 pairs.',
  })
  relatedExams!: RelatedExamPairDoc[];
  @ApiProperty({
    enum: ['exact', 'category'],
    nullable: true,
    example: 'exact',
    description:
      'How the first person is matched with the second: a shared exam (exact), an exam in the same category the second lets related exams find (category), or neither (null). The score is on that match.',
  })
  matchKind!: 'exact' | 'category' | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'gb-final-frca',
    description: 'The first person’s exam the score is on.',
  })
  examId!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'gb-final-frca',
    description: 'The second person’s exam the score is on: the same as `examId` when exact.',
  })
  secondExamId!: string | null;
  @ApiProperty({ example: 78 }) percent!: number;
  @ApiProperty({ enum: RATINGS }) rating!: string;
  @ApiProperty({ type: [CheckFactorDoc] }) factors!: CheckFactorDoc[];
  @ApiProperty({
    type: SeesDoc,
    description: 'Whether the first person sees the second in Discover.',
  })
  firstSeesSecond!: SeesDoc;
  @ApiProperty({ type: SeesDoc }) secondSeesFirst!: SeesDoc;
}

class TotalsDoc {
  @ApiProperty({ example: 120 }) sent!: number;
  @ApiProperty({ example: 64 }) accepted!: number;
  @ApiProperty({ example: 18 }) declined!: number;
  @ApiProperty({ example: 10 }) expired!: number;
  @ApiProperty({ example: 6 }) withdrawn!: number;
  @ApiProperty({ example: 22 }) pending!: number;
  @ApiProperty({ example: 0.696, description: 'Accepted ÷ (accepted + declined + expired).' })
  acceptanceRate!: number;
  @ApiProperty({ type: Number, nullable: true, example: 5.5 }) medianReplyHours!: number | null;
  @ApiProperty({ example: 64 }) newConnections!: number;
  @ApiProperty({ example: 3 }) removedConnections!: number;
  @ApiProperty({ example: 9, description: 'Times someone hit the weekly limit.' })
  limitReached!: number;
  @ApiProperty({ example: 2 }) blocks!: number;
  @ApiProperty({ example: 1 }) reports!: number;
}
class FunnelDoc {
  @ApiProperty({ enum: ['discover', 'profile', 'request', 'accepted'] }) key!: string;
  @ApiProperty({ example: 'Opened Discover' }) label!: string;
  @ApiProperty({ example: 240, description: 'Different candidates.' }) users!: number;
}
class DailyDoc {
  @ApiProperty({ example: '2026-12-11' }) date!: string;
  @ApiProperty({ example: 6 }) sent!: number;
  @ApiProperty({ example: 3 }) accepted!: number;
}
class BandDoc {
  @ApiProperty({ enum: RATINGS }) band!: string;
  @ApiProperty({ example: 40 }) sent!: number;
  @ApiProperty({ example: 31 }) accepted!: number;
  @ApiProperty({ example: 0.775 }) rate!: number;
}
class SupplyDoc {
  @ApiProperty({ example: 'gb-final-frca' }) examId!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
  @ApiProperty({ example: 38 }) candidates!: number;
  @ApiProperty({
    example: 4,
    description:
      'Nobody on the exam or a related one (same category) scores at or above the minimum for them, so they get no recommendations. Discover still lists everyone on the exam to them.',
  })
  withoutMatches!: number;
}
export class MatchingActivityDoc {
  @ApiProperty({ enum: ACTIVITY_PERIODS }) period!: string;
  @ApiProperty({ format: 'date-time' }) from!: string;
  @ApiProperty({ format: 'date-time' }) to!: string;
  @ApiProperty({
    enum: ['hour', 'day'],
    description:
      'What each daily entry covers: an hour (ISO time) for one day, otherwise a day (YYYY-MM-DD).',
  })
  bucket!: string;
  @ApiProperty({ type: TotalsDoc }) totals!: TotalsDoc;
  @ApiProperty({ type: [FunnelDoc] }) funnel!: FunnelDoc[];
  @ApiProperty({ type: [DailyDoc] }) daily!: DailyDoc[];
  @ApiProperty({ type: [BandDoc] }) scoreBands!: BandDoc[];
  @ApiProperty({ type: [SupplyDoc] }) exams!: SupplyDoc[];
}

class RequestLogItemDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: NamedDoc }) sender!: NamedDoc;
  @ApiProperty({ type: NamedDoc }) recipient!: NamedDoc;
  @ApiProperty({ example: 'gb-final-frca' }) examId!: string;
  @ApiProperty({ example: 'Final FRCA' }) examName!: string;
  @ApiProperty({ example: 88 }) matchPercent!: number;
  @ApiProperty({ enum: REQUEST_STATUSES }) status!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) respondedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ example: true, description: 'A note was sent. Its text is private.' })
  hasNote!: boolean;
}
export class RequestLogPageDoc {
  @ApiProperty({ type: [RequestLogItemDoc] }) items!: RequestLogItemDoc[];
  @ApiProperty({ example: 120 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 25 }) pageSize!: number;
}

class UserVisibilityDoc {
  @ApiProperty({ enum: ['same-exam', 'everyone', 'invite-only'] }) visibility!: string;
  @ApiProperty() showProfession!: boolean;
  @ApiProperty() showEducationLevel!: boolean;
  @ApiProperty() showExamDate!: boolean;
}
class UserAllowanceDoc {
  @ApiProperty({ example: 2 }) used!: number;
  @ApiProperty({ example: 5, nullable: true, description: 'From their plan; null: unlimited.' })
  limit!: number | null;
  @ApiProperty({ format: 'date-time' }) resetsAt!: string;
}
class UserPartnerDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Chidi Obi' }) name!: string;
  @ApiProperty({ format: 'date-time' }) since!: string;
}
class UserRequestDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: ['sent', 'received'] }) direction!: string;
  @ApiProperty({ type: NamedDoc }) otherUser!: NamedDoc;
  @ApiProperty({ enum: REQUEST_STATUSES }) status!: string;
  @ApiProperty({ example: 81 }) matchPercent!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
class CountPairDoc {
  @ApiProperty({ example: 1 }) made!: number;
  @ApiProperty({ example: 0 }) received!: number;
}
export class UserMatchingDoc {
  @ApiProperty({ type: UserVisibilityDoc, nullable: true }) visibility!: UserVisibilityDoc | null;
  @ApiProperty({ type: [ExamDoc] }) exams!: ExamDoc[];
  @ApiProperty({ type: UserAllowanceDoc }) allowance!: UserAllowanceDoc;
  @ApiProperty({ type: [UserPartnerDoc] }) partners!: UserPartnerDoc[];
  @ApiProperty({ type: [UserRequestDoc], description: 'The latest 20, sent and received.' })
  requests!: UserRequestDoc[];
  @ApiProperty({ type: CountPairDoc }) blocks!: CountPairDoc;
  @ApiProperty({ type: CountPairDoc }) reports!: CountPairDoc;
}
