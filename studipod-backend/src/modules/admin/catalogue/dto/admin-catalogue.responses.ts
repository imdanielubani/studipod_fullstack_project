import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// Swagger shapes of the admin catalogue responses.

const STATUS = {
  enum: ['live', 'hidden'],
  example: 'live',
  description: 'Hidden items aren’t offered to new candidates; people who chose them keep them.',
};

class EditorDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) name!: string;
}

export class AdminExamDoc {
  @ApiProperty({ example: 'gb-final-frca', description: 'Stable id stored in onboarding answers.' })
  id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
  @ApiProperty({ example: 'GB' }) countryCode!: string;
  @ApiProperty({ example: 'United Kingdom' }) countryName!: string;
  @ApiProperty({ example: 'health', nullable: true, type: String, description: 'Category.' })
  groupId!: string | null;
  @ApiProperty({ example: 'Health', nullable: true, type: String }) groupName!: string | null;
  @ApiProperty({ example: 'Royal College of Anaesthetists' }) organisation!: string;
  @ApiProperty({ example: 'The final anaesthesia exam: written papers and structured oral exams.' })
  summary!: string;
  @ApiProperty({ example: 'The Final FRCA is the last Royal College of Anaesthetists exam…' })
  about!: string;
  @ApiProperty({ example: ['Clinical anaesthesia', 'Pharmacology'] }) covers!: string[];
  @ApiProperty({ example: [3, 9], description: 'Usual months, 1-12 ascending.' })
  usualMonths!: number[];
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ example: 1284, description: 'Candidates who chose it.' }) candidates!: number;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiPropertyOptional({ type: EditorDoc, nullable: true }) updatedBy!: EditorDoc | null;
}

export class AdminProfessionDoc {
  @ApiProperty({ example: 'medical-doctor' }) id!: string;
  @ApiProperty({ example: 'Medical doctor' }) name!: string;
  @ApiProperty({ example: 'health' }) groupId!: string;
  @ApiProperty({ example: 'Health' }) groupName!: string;
  @ApiProperty({ example: true, description: 'In the first list on onboarding step 3.' })
  popular!: boolean;
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ example: 5912 }) candidates!: number;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class AdminLevelDoc {
  @ApiProperty({ example: 'postgraduate' }) id!: string;
  @ApiProperty({ example: 'Postgraduate degree (Master’s or equivalent)' }) name!: string;
  @ApiProperty({ example: 'Postgraduate degree' }) shortName!: string;
  @ApiProperty({ example: null, nullable: true, type: String }) hint!: string | null;
  @ApiProperty({ example: 5, description: '1-based place in the order candidates see.' })
  position!: number;
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ example: 4105 }) candidates!: number;
}

export class AdminGroupDoc {
  @ApiProperty({ example: 'health' }) id!: string;
  @ApiProperty({ example: 'Health' }) name!: string;
  @ApiProperty({ example: 9 }) professions!: number;
  @ApiProperty({ example: 30, description: 'Exams in this category.' }) exams!: number;
  @ApiProperty({
    example: ['Medical doctor', 'Nurse or midwife', 'Pharmacist'],
    description: 'The first three.',
  })
  professionNames!: string[];
  @ApiProperty({ example: 10867 }) candidates!: number;
}

export class AdminLanguageDoc {
  @ApiProperty({ example: 'en' }) code!: string;
  @ApiProperty({ example: 'English' }) name!: string;
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ example: 9318, description: 'Candidates whose main language it is.' })
  mainCandidates!: number;
  @ApiProperty({ example: 1204, description: 'Candidates who also speak it.' })
  otherCandidates!: number;
}

export class AdminCountryDoc {
  @ApiProperty({ example: 'GB' }) code!: string;
  @ApiProperty({ example: 'United Kingdom' }) name!: string;
  @ApiProperty({ example: false }) hidden!: boolean;
  @ApiProperty({ enum: ['region', 'state'], example: 'region' }) regionKind!: string;
  @ApiProperty({ example: 12, description: '0: candidates pick the whole country.' })
  regions!: number;
  @ApiProperty({ example: ['Europe/London'] }) timezones!: string[];
  @ApiProperty({ example: 14, description: 'Live exams.' }) exams!: number;
  @ApiProperty({ example: 4812 }) candidates!: number;
}

export class AdminTimezoneDoc {
  @ApiProperty({ example: 'Europe/London' }) id!: string;
  @ApiProperty({ example: 'London' }) name!: string;
}

export class AdminRegionDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    example: 'london',
    description: 'Stable id within the country, stored in onboarding answers.',
  })
  slug!: string;
  @ApiProperty({ example: 'GB' }) countryCode!: string;
  @ApiProperty({ example: 'London' }) name!: string;
  @ApiProperty({ type: [AdminTimezoneDoc] }) timezones!: AdminTimezoneDoc[];
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ example: 1920 }) candidates!: number;
}

export class AdminRequestDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['exam', 'profession'] }) type!: string;
  @ApiProperty({ example: 'MRCEM Primary' }) name!: string;
  @ApiProperty({ example: 'GB', nullable: true, type: String }) countryCode!: string | null;
  @ApiProperty({ example: 'United Kingdom', nullable: true, type: String }) countryName!:
    string | null;
  @ApiProperty({
    example: 'health',
    nullable: true,
    type: String,
    description: 'Exams: the category it was asked under.',
  })
  groupId!: string | null;
  @ApiProperty({ example: 'Health', nullable: true, type: String }) groupName!: string | null;
  @ApiProperty({ enum: ['waiting', 'added', 'matched', 'declined'] }) status!: string;
  @ApiProperty({ example: 12 }) askedCount!: number;
  @ApiProperty({ format: 'date-time' }) firstAskedAt!: string;
  @ApiProperty({ format: 'date-time' }) lastAskedAt!: string;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) resolvedAt!: string | null;
  @ApiPropertyOptional({ type: EditorDoc, nullable: true }) resolvedBy!: EditorDoc | null;
  @ApiProperty({ example: null, nullable: true, type: String }) resultId!: string | null;
  @ApiProperty({ example: null, nullable: true, type: String }) resultName!: string | null;
  @ApiProperty({
    example: null,
    nullable: true,
    type: String,
    enum: ['not-supported', 'duplicate', 'spam-or-unclear'],
  })
  declineReason!: string | null;
  @ApiProperty({ example: null, nullable: true, type: String }) declineMessage!: string | null;
  @ApiProperty({
    example: ['Royal College of Emergency Medicine'],
    description: 'Up to 5 recent details candidates added.',
  })
  details!: string[];
}

export class AdminRequestCountsDoc {
  @ApiProperty({ example: 9 }) waiting!: number;
  @ApiProperty({ example: 24, description: 'Added or matched.' }) added!: number;
  @ApiProperty({ example: 6 }) declined!: number;
  @ApiProperty({ example: 46, description: 'Candidates across waiting requests.' })
  candidatesWaiting!: number;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) oldestWaitingAt!:
    string | null;
}
