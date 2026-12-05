import { ApiProperty } from '@nestjs/swagger';

// Swagger shapes of the Exam directory and My exams responses.

export class ExamCategoryDoc {
  @ApiProperty({ example: 'health' })
  id!: string;
  @ApiProperty({ example: 'Medical' })
  label!: string;
}

export class ExamCountryDoc {
  @ApiProperty({ example: 'GB' })
  code!: string;
  @ApiProperty({ example: 'United Kingdom' })
  name!: string;
}

export class ExamFiltersDoc {
  @ApiProperty({ type: [ExamCategoryDoc], description: 'Every category, in order.' })
  categories!: ExamCategoryDoc[];

  @ApiProperty({
    type: [ExamCountryDoc],
    description: 'Countries with at least one listed exam, by name.',
  })
  countries!: ExamCountryDoc[];

  @ApiProperty({
    example: 'health',
    nullable: true,
    type: String,
    description: 'The category of the candidate’s profession: where the Category filter starts.',
  })
  defaultCategory!: string | null;

  @ApiProperty({
    example: 'GB',
    nullable: true,
    type: String,
    description: 'Where the candidate lives (onboarding step 2).',
  })
  homeCountry!: string | null;
}

export class DirectoryExamDoc {
  @ApiProperty({ example: 'gb-final-frca' })
  id!: string;
  @ApiProperty({ example: 'Final FRCA' })
  name!: string;
  @ApiProperty({ example: 'GB' })
  countryCode!: string;
  @ApiProperty({ example: 'United Kingdom' })
  countryName!: string;
  @ApiProperty({ example: 'health', nullable: true, type: String })
  categoryId!: string | null;
  @ApiProperty({ example: 'Medical', nullable: true, type: String })
  categoryName!: string | null;
  @ApiProperty({ example: 'Royal College of Anaesthetists', description: 'May be empty.' })
  organisation!: string;
  @ApiProperty({
    example: 'The final anaesthesia exam: written papers and structured oral exams.',
    description: 'May be empty.',
  })
  summary!: string;
  @ApiProperty({ example: 1240, description: 'Candidates preparing for it on StudiPod.' })
  preparing!: number;
  @ApiProperty({ example: false })
  isInMyExams!: boolean;
}

export class MyExamDoc {
  @ApiProperty({ example: 'gb-final-frca' })
  id!: string;
  @ApiProperty({ example: 'Final FRCA' })
  name!: string;
  @ApiProperty({ example: 'GB' })
  countryCode!: string;
  @ApiProperty({ example: 'United Kingdom' })
  countryName!: string;
  @ApiProperty({ example: 'health', nullable: true, type: String })
  categoryId!: string | null;
  @ApiProperty({ example: 'Medical', nullable: true, type: String })
  categoryName!: string | null;
  @ApiProperty({ example: 'Royal College of Anaesthetists' })
  organisation!: string;
  @ApiProperty({ example: true, description: 'The first exam is the main one.' })
  isPrimary!: boolean;
  @ApiProperty({
    example: true,
    description: 'False once StudiPod hid it: it stays here but can’t be added again.',
  })
  isListed!: boolean;
  @ApiProperty({
    example: '2027-09',
    nullable: true,
    type: String,
    description: 'The month chosen in onboarding.',
  })
  examMonth!: string | null;
  @ApiProperty({
    example: ['2027-09-15'],
    description: 'Main exam only: the days the candidate sits it (onboarding step 7).',
  })
  examDays!: string[];
  @ApiProperty({ example: ['Pharmacology', 'Physiology'] })
  subjects!: string[];
  @ApiProperty({ example: ['Physics & clinical measurement'] })
  weakAreas!: string[];
}

export class DirectoryExamDetailDoc extends DirectoryExamDoc {
  @ApiProperty({ example: 'The Final FRCA is the last Royal College of Anaesthetists exam…' })
  about!: string;
  @ApiProperty({ example: ['Clinical anaesthesia', 'Pharmacology'] })
  covers!: string[];
  @ApiProperty({
    example: [3, 9],
    description: 'Months it is usually sat (1-12). All twelve: all year. Empty: not stated.',
  })
  usualMonths!: number[];
  @ApiProperty({
    example: 980,
    nullable: true,
    type: Number,
    description:
      'Of those preparing, how many are within an hour of the candidate’s time zone; null when the candidate has none.',
  })
  inTimezone!: number | null;
  @ApiProperty({ type: MyExamDoc, nullable: true, description: 'Set when it is in My exams.' })
  myExam!: MyExamDoc | null;
}
