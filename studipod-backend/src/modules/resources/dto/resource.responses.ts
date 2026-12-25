import { ApiProperty } from '@nestjs/swagger';
import {
  RESOURCE_FILE_TYPES,
  RESOURCE_KINDS,
  RESOURCE_SOURCES,
  RESOURCE_STATUSES,
} from '../resources.constants';

// OpenAPI models of the Resource library, shared by the candidate and admin routes.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-25T10:00:00.000Z';

export class NamedRefDoc {
  @ApiProperty({ example: 'gb-plab-1' }) id!: string;
  @ApiProperty({ example: 'PLAB 1' }) name!: string;
}

export class ResourcePersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Amara Nwosu' }) fullName!: string;
  @ApiProperty({
    example: 'https://media.studipod.com/photos/a.webp',
    nullable: true,
    type: String,
  })
  photoUrl!: string | null;
}

export class ResourceDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'PLAB 1 High Yield Revision Checklist' }) title!: string;
  @ApiProperty({ example: 'A topic by topic checklist for the last four weeks.' })
  description!: string;
  @ApiProperty({ enum: RESOURCE_FILE_TYPES, example: 'pdf' }) fileType!: string;
  @ApiProperty({ enum: RESOURCE_KINDS, example: 'pdf', description: 'For the type icon.' })
  kind!: string;
  @ApiProperty({ example: 482_113 }) sizeBytes!: number;
  @ApiProperty({ type: NamedRefDoc, nullable: true, description: 'Null for a whole category.' })
  exam!: NamedRefDoc | null;
  @ApiProperty({
    type: NamedRefDoc,
    nullable: true,
    description: 'The category it is for, or its exam’s category.',
  })
  category!: NamedRefDoc | null;
  @ApiProperty({ example: false, description: 'True when it is for every exam in the category.' })
  isWholeCategory!: boolean;
  @ApiProperty({ example: null, nullable: true, type: String }) topic!: string | null;
  @ApiProperty({ enum: RESOURCE_SOURCES, example: 'studipod' }) source!: string;
  @ApiProperty({
    type: ResourcePersonDoc,
    nullable: true,
    description: 'The candidate who added it; null for the StudiPod team.',
  })
  uploader!: ResourcePersonDoc | null;
  @ApiProperty({ example: 12, description: 'Every download by candidates.' })
  downloadCount!: number;
  @ApiProperty({
    enum: RESOURCE_STATUSES,
    example: 'live',
    description: 'Candidates only see removed ones among their own uploads.',
  })
  status!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: null, nullable: true, type: String }) editedAt!: string | null;
}

export class ResourceUploadDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({
    example: 'https://storage.example.com/studipod-private/resources/…?X-Amz-Signature=…',
    description: 'PUT the file here with exactly `contentType`, before `expiresAt`.',
  })
  uploadUrl!: string;
  @ApiProperty({ example: 'application/pdf' }) contentType!: string;
  @ApiProperty({ enum: RESOURCE_FILE_TYPES, example: 'pdf' }) fileType!: string;
  @ApiProperty({ example: 482_113 }) sizeBytes!: number;
  @ApiProperty({ example: AT }) expiresAt!: string;
}

export class ResourceDownloadDoc {
  @ApiProperty({
    example:
      'https://storage.example.com/studipod-private/resources/…?response-content-disposition=attachment…',
    description:
      'A signed link that saves the file (Content-Disposition attachment). Open it at once: navigate to it, so phones save it too.',
  })
  url!: string;
  @ApiProperty({ example: 'PLAB 1 High Yield Revision Checklist.pdf' }) fileName!: string;
  @ApiProperty({ example: AT }) expiresAt!: string;
  @ApiProperty({ example: 13, description: 'The total downloads now.' }) downloadCount!: number;
}

export class ExamOptionDoc extends NamedRefDoc {
  @ApiProperty({ example: 'health', nullable: true, type: String }) categoryId!: string | null;
  @ApiProperty({ example: 'GB' }) countryCode!: string;
  @ApiProperty({ type: [String], example: ['Cardiology', 'Respiratory'] }) topics!: string[];
}

export class ResourceOptionsDoc {
  @ApiProperty({ type: [ExamOptionDoc] }) exams!: ExamOptionDoc[];
  @ApiProperty({ type: [NamedRefDoc], example: [{ id: 'health', name: 'Health' }] })
  categories!: NamedRefDoc[];
}
