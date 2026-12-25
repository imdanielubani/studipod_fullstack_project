import { ApiProperty } from '@nestjs/swagger';
import { ResourceDoc, ResourceOptionsDoc } from '../../../modules/resources/dto/resource.responses';

export class CandidateResourceDoc extends ResourceDoc {
  @ApiProperty({
    example: false,
    description: 'The candidate added it: they can edit and delete it.',
  })
  isMine!: boolean;
  @ApiProperty({
    example: false,
    description: 'The candidate already has an open report about it.',
  })
  isReported!: boolean;
}

export class CandidateResourcePageDoc {
  @ApiProperty({ type: [CandidateResourceDoc] }) items!: CandidateResourceDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 42 }) total!: number;
  @ApiProperty({ example: 3 }) totalPages!: number;
}

export class CandidateResourceOptionsDoc extends ResourceOptionsDoc {
  @ApiProperty({
    type: [String],
    example: ['gb-plab-1'],
    description: 'The candidate’s My exams, for the "My exams" shortcut.',
  })
  myExamIds!: string[];
}
