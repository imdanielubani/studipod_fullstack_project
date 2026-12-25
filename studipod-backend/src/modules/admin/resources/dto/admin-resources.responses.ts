import { ApiProperty } from '@nestjs/swagger';
import {
  NamedRefDoc,
  ResourceDoc,
  ResourcePersonDoc,
} from '../../../resources/dto/resource.responses';
import { RESOURCE_REPORT_REASONS } from '../../../resources/resources.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-25T10:00:00.000Z';

export class AdminResourceRowDoc extends ResourceDoc {
  @ApiProperty({ example: 9, description: 'Different candidates who downloaded it.' })
  uniqueDownloaders!: number;
  @ApiProperty({ example: 0, description: 'Reports still open.' }) openReports!: number;
}

class AdminResourceCountsDoc {
  @ApiProperty({ example: 42 }) all!: number;
  @ApiProperty({ example: 40 }) live!: number;
  @ApiProperty({ example: 2 }) removed!: number;
  @ApiProperty({ example: 1 }) reported!: number;
}

export class AdminResourcePageDoc {
  @ApiProperty({ type: [AdminResourceRowDoc] }) items!: AdminResourceRowDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 42 }) total!: number;
  @ApiProperty({ example: 3 }) totalPages!: number;
  @ApiProperty({
    type: AdminResourceCountsDoc,
    description: 'For the status tabs (other filters apply).',
  })
  counts!: AdminResourceCountsDoc;
}

export class AdminResourcesSummaryDoc {
  @ApiProperty({ example: 2, description: 'Reports about resources still open.' })
  openReports!: number;
}

class AdminResourceFileDoc {
  @ApiProperty({ example: 'Sepsis notes final.pdf' }) originalFileName!: string;
  @ApiProperty({ example: 'application/pdf' }) contentType!: string;
}

class AdminRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) fullName!: string;
}

class AdminResourceRemovalDoc {
  @ApiProperty({ example: AT }) removedAt!: string;
  @ApiProperty({ example: 'Shares questions from a live paper.' }) reason!: string;
  @ApiProperty({ type: AdminRefDoc, nullable: true }) removedBy!: AdminRefDoc | null;
}

export class AdminResourceReportDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: RESOURCE_REPORT_REASONS, example: 'spam' }) reason!: string;
  @ApiProperty({ example: null, nullable: true, type: String }) details!: string | null;
  @ApiProperty({ enum: ['open', 'resolved'], example: 'open' }) status!: string;
  @ApiProperty({ type: ResourcePersonDoc }) reporter!: ResourcePersonDoc;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: null, nullable: true, type: String }) resolvedAt!: string | null;
  @ApiProperty({ example: null, nullable: true, type: String }) resolutionNote!: string | null;
  @ApiProperty({ type: AdminRefDoc, nullable: true }) resolvedBy!: AdminRefDoc | null;
}

class AdminUploaderDoc extends ResourcePersonDoc {
  @ApiProperty({ example: 'amara.nwosu@example.com' }) email!: string;
  @ApiProperty({ example: 'active' }) status!: string;
  @ApiProperty({ example: 3, description: 'Resources this candidate added.' })
  resourceCount!: number;
}

export class AdminResourceDetailDoc extends AdminResourceRowDoc {
  @ApiProperty({ type: AdminResourceFileDoc }) file!: AdminResourceFileDoc;
  @ApiProperty({
    type: AdminUploaderDoc,
    nullable: true,
    description: 'The candidate who added it; null for the StudiPod team.',
  })
  uploaderCard!: AdminUploaderDoc | null;
  @ApiProperty({
    type: AdminRefDoc,
    nullable: true,
    description: 'The administrator who added a StudiPod team resource.',
  })
  addedBy!: AdminRefDoc | null;
  @ApiProperty({ type: AdminResourceRemovalDoc, nullable: true })
  removal!: AdminResourceRemovalDoc | null;
  @ApiProperty({ type: [AdminResourceReportDoc] }) reports!: AdminResourceReportDoc[];
}

class AdminDownloaderDoc {
  @ApiProperty({ type: ResourcePersonDoc }) user!: ResourcePersonDoc;
  @ApiProperty({ example: 2 }) downloads!: number;
  @ApiProperty({ example: AT }) firstDownloadedAt!: string;
  @ApiProperty({ example: AT }) lastDownloadedAt!: string;
}

export class AdminDownloaderPageDoc {
  @ApiProperty({ type: [AdminDownloaderDoc] }) items!: AdminDownloaderDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 9, description: 'Unique candidates.' }) total!: number;
  @ApiProperty({ example: 1 }) totalPages!: number;
  @ApiProperty({ example: 12 }) totalDownloads!: number;
}

export { NamedRefDoc };
