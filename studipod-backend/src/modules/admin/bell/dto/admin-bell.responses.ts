import { ApiProperty } from '@nestjs/swagger';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-25T10:00:00.000Z';

export class AdminNotificationDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({
    example: 'resource.added',
    description: 'What happened: `resource.added`, `resource.reported`. More may be added.',
  })
  type!: string;
  @ApiProperty({ example: 'New resource from Amara Nwosu' }) title!: string;
  @ApiProperty({ example: 'PLAB 1 revision notes, for PLAB 1.' }) body!: string;
  @ApiProperty({
    example: `/resources/${ID}`,
    nullable: true,
    type: String,
    description: 'A dashboard path to open when the notice is clicked.',
  })
  link!: string | null;
  @ApiProperty({ example: null, nullable: true, type: String }) readAt!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
}

export class AdminNotificationPageDoc {
  @ApiProperty({ type: [AdminNotificationDoc] }) items!: AdminNotificationDoc[];
  @ApiProperty({ example: 3, description: 'Unread notices in this administrator’s bell.' })
  unreadCount!: number;
  @ApiProperty({
    example: null,
    nullable: true,
    type: String,
    description: 'Pass as `before` for older notices; null at the end.',
  })
  nextCursor!: string | null;
}

export class AdminBellUnreadDoc {
  @ApiProperty({ example: 2 }) unreadCount!: number;
}
