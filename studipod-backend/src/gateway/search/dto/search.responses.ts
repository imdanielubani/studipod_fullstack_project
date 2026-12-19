import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SESSION_STATUSES } from '../../../modules/bookings/bookings.constants';
import { SEARCH_TYPES } from '../search.constants';

// Swagger shapes of the webapp global search.

const RELATIONS = ['none', 'requested', 'received', 'connected'] as const;

class SearchItemDoc {
  @ApiProperty({
    example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
    description:
      'What to open: the person (`/people/{id}`), exam (`/exams/{id}`), group (`/groups/{id}`), session (`/sessions/{id}`) or chat (`/messages/{id}`).',
  })
  id!: string;

  @ApiProperty({
    example: 'Sarah Kelly',
    description: 'Full name, exam, group, session title or who the chat is with.',
  })
  title!: string;

  @ApiProperty({
    example: 'Final FRCA',
    nullable: true,
    type: String,
    description:
      'People: the exam they share with the candidate. Exams: the body and country. Groups: their exam. Sessions: the subject. Chats: null.',
  })
  subtitle!: string | null;

  @ApiProperty({ example: 'SK', nullable: true, type: String })
  initials!: string | null;

  @ApiProperty({
    example: 'https://media.studipod.com/photos/0193a0b4.webp',
    nullable: true,
    type: String,
    description: 'People and one-to-one chats: their profile photo.',
  })
  photoUrl!: string | null;

  @ApiPropertyOptional({
    enum: RELATIONS,
    description: 'People: partner (`connected`), a request either way, or none.',
  })
  relation?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Exams: in My exams. Groups: the candidate is a member.',
  })
  isMine?: boolean;

  @ApiPropertyOptional({ example: 12, description: 'Groups: members.' })
  memberCount?: number;

  @ApiPropertyOptional({ example: '2026-12-20T18:00:00.000Z', description: 'Sessions.' })
  startsAt?: string;

  @ApiPropertyOptional({ enum: SESSION_STATUSES, description: 'Sessions.' })
  status?: string;

  @ApiPropertyOptional({ enum: ['direct', 'group'], description: 'Chats.' })
  kind?: string;
}

class SearchSectionDoc {
  @ApiProperty({ enum: SEARCH_TYPES })
  type!: string;

  @ApiProperty({ type: [SearchItemDoc] })
  items!: SearchItemDoc[];

  @ApiProperty({
    example: '5',
    nullable: true,
    type: String,
    description:
      'Send as `cursor` with `types` set to this section alone for more; null at the end.',
  })
  nextCursor!: string | null;
}

export class SearchDoc {
  @ApiProperty({ example: 'pharm', description: 'The search, trimmed.' })
  query!: string;

  @ApiProperty({
    type: [SearchSectionDoc],
    description:
      'One per section asked for, in this order: people, exams, groups, sessions, chats.',
  })
  sections!: SearchSectionDoc[];
}
