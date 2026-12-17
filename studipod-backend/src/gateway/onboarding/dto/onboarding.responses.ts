import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SharedExamDoc } from '../../partners/dto/partners.responses';
import {
  CandidateExamAnswerDto,
  CandidateExamDaysAnswerDto,
  CandidateLocationAnswerDto,
  CandidateProfessionAnswerDto,
  CandidateStudyStyleAnswerDto,
  CandidateSubjectsAnswerDto,
  CandidateVisibilityAnswerDto,
} from './onboarding.dto';
import { STEP_IDS } from '../onboarding.constants';

// Swagger shapes of the onboarding and catalogue responses.

export class OnboardingAnswersDoc {
  @ApiPropertyOptional({ type: CandidateLocationAnswerDto })
  location?: CandidateLocationAnswerDto;
  @ApiPropertyOptional({ type: CandidateProfessionAnswerDto })
  profession?: CandidateProfessionAnswerDto;
  @ApiPropertyOptional({ type: CandidateExamAnswerDto })
  exam?: CandidateExamAnswerDto;
  @ApiPropertyOptional({ type: CandidateSubjectsAnswerDto })
  subjects?: CandidateSubjectsAnswerDto;
  @ApiPropertyOptional({ type: CandidateStudyStyleAnswerDto, name: 'study-style' })
  'study-style'?: CandidateStudyStyleAnswerDto;
  @ApiPropertyOptional({ type: CandidateExamDaysAnswerDto, name: 'exam-days' })
  'exam-days'?: CandidateExamDaysAnswerDto;
  @ApiPropertyOptional({ type: CandidateVisibilityAnswerDto })
  visibility?: CandidateVisibilityAnswerDto;
}

export class OnboardingProgressDoc {
  @ApiProperty({
    enum: STEP_IDS,
    example: 'profession',
    description: 'The first step not yet done.',
  })
  currentStep!: string;

  @ApiProperty({ enum: STEP_IDS, isArray: true, example: ['welcome', 'location'] })
  completedSteps!: string[];

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { location: 'United Kingdom · London', exam: 'Final FRCA · Sep 2027' },
    description: 'Sidebar summary per saved step, formatted by the server (en-GB).',
  })
  summaries!: Record<string, string>;

  @ApiProperty({
    example: 40,
    minimum: 0,
    maximum: 100,
    description:
      'Profile completion. Answered steps: Welcome 10, Location 15, Profession 15, Exam 15, Subjects 10, Study style 10, Exam days 10, Visibility 5; photo 10. Skipped steps add nothing.',
  })
  completion!: number;

  @ApiProperty({ type: OnboardingAnswersDoc })
  answers!: OnboardingAnswersDoc;

  @ApiProperty({ example: false })
  isFinished!: boolean;

  @ApiProperty({ example: false })
  hasPhoto!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://media.studipod.com/candidates/0b6f…/photo-5c1e….webp',
    description:
      'The candidate’s own photo (512 px WebP) for the app shell, Settings and Messages; null without one, or while file storage has no public address.',
  })
  photoUrl!: string | null;
}

export class PartnerMatchDoc {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ example: 'Chidi Okafor', description: 'First and last name.' })
  displayName!: string;
  @ApiProperty({
    example: 'Medical doctor',
    description:
      'Who they are, shown on the card; not a reason they were suggested. Empty when they hide their profession.',
  })
  profession!: string;
  @ApiProperty({ example: 'Yorkshire and the Humber' })
  city!: string;
  @ApiProperty({ example: 'free Tue & Thu evenings' })
  availability!: string;
  @ApiProperty({
    example: 94,
    minimum: 0,
    maximum: 99,
    description:
      'The Find partners score on their best match (a shared exam before a related one); may be under the minimum.',
  })
  matchPercent!: number;
  @ApiProperty({
    enum: ['exact', 'category'],
    example: 'exact',
    description:
      '`exact`: they prepare for one of the candidate’s exams. `category`: for an exam in the same category (Exam directory), and they chose “Everyone on StudiPod”.',
  })
  matchKind!: 'exact' | 'category';
  @ApiProperty({ example: 'Final FRCA', description: 'Their exam the match is on.' })
  examName!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Anaesthetics',
    description: 'The category (Exam directory) of that exam; null when it has none.',
  })
  categoryName!: string | null;
  @ApiProperty({
    type: [SharedExamDoc],
    description:
      'Every exam both prepare for, the candidate’s primary (onboarding) exam first and marked `primary`; empty for a related match. The card names them: “Also preparing for Final FRCA and Primary FRCA”, “… and 2 more” beyond two.',
  })
  sharedExams!: SharedExamDoc[];
  @ApiProperty({
    example: 1,
    description:
      'How many exams both prepare for. Suggestions rank more shared exams first, then the primary exam, then the minimum score and the score.',
  })
  sharedCount!: number;
  @ApiProperty({ type: String, nullable: true, example: null })
  photoUrl!: string | null;
}

export class OnboardingFinishDoc {
  @ApiProperty({ type: OnboardingProgressDoc })
  progress!: OnboardingProgressDoc;

  @ApiProperty({
    type: [PartnerMatchDoc],
    description:
      'Up to 3 suggested partners sharing an exam or a category: at or above the minimum score first, then the best of the rest; within each, shared exams before related ones. Empty (shows "No matches yet") only when nobody shares an exam or a category.',
  })
  matches!: PartnerMatchDoc[];
}

export class CountryDoc {
  @ApiProperty({ example: 'GB' })
  code!: string;
  @ApiProperty({ example: 'United Kingdom' })
  name!: string;
  @ApiProperty({ example: 'UK' })
  shortName!: string;
}

export class RegionTimezoneDoc {
  @ApiProperty({ example: 'Europe/London' })
  id!: string;
  @ApiProperty({ example: 'London' })
  name!: string;
}

export class RegionDoc {
  @ApiProperty({ example: 'london' })
  id!: string;
  @ApiProperty({ example: 'London' })
  name!: string;
  @ApiProperty({ type: [RegionTimezoneDoc], description: 'More than one: the candidate picks.' })
  timezones!: RegionTimezoneDoc[];
}

export class RegionCatalogueDoc {
  @ApiProperty({ enum: ['region', 'state'], example: 'region' })
  kind!: string;
  @ApiProperty({ type: [RegionDoc] })
  regions!: RegionDoc[];
}

export class CatalogueItemDoc {
  @ApiProperty({ example: 'medical-doctor' })
  id!: string;
  @ApiProperty({ example: 'Medical doctor' })
  label!: string;
  @ApiPropertyOptional({ example: 'Medical', description: 'Category (group), or a hint.' })
  meta?: string;
  @ApiPropertyOptional({ example: 'Postgraduate degree' })
  shortLabel?: string;
}

export class ProfessionCategoryDoc {
  @ApiProperty({ example: 'health' })
  id!: string;
  @ApiProperty({ example: 'Medical' })
  label!: string;
}

export class ProfessionDoc {
  @ApiProperty({ example: 'medical-doctor' })
  id!: string;
  @ApiProperty({ example: 'Medical doctor' })
  label!: string;
  @ApiProperty({ example: 'health', description: 'The profession category (group) id.' })
  categoryId!: string;
}

export class ExamDoc {
  @ApiProperty({ example: 'gb-final-frca' })
  id!: string;
  @ApiProperty({ example: 'Final FRCA' })
  name!: string;
  @ApiProperty({ example: 'GB' })
  country!: string;
}

export class LanguageDoc {
  @ApiProperty({ example: 'en' })
  code!: string;
  @ApiProperty({ example: 'English' })
  name!: string;
}
