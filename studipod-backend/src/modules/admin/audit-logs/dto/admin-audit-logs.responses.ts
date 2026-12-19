import { ApiProperty } from '@nestjs/swagger';
import { AUDIT_AREA_KEYS, AUDIT_TARGET_KEYS } from '../audit-log-views';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-19T10:00:00.000Z';

class AuditAdministratorDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Ada Lovelace' }) fullName!: string;
  @ApiProperty({ example: 'AL' }) initials!: string;
  @ApiProperty({ example: 'ada.lovelace@studipod.com' }) email!: string;
  @ApiProperty({ type: String, nullable: true }) photoUrl!: string | null;
}

class AuditTargetDoc {
  @ApiProperty({
    example: 'user',
    description: `One of ${AUDIT_TARGET_KEYS.join(', ')}, or feed_item (no page).`,
  })
  type!: string;
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'usr_2f81c0aa' }) label!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: `/users/${ID}`,
    description: 'The console page about it, when there is one.',
  })
  href!: string | null;
}

export class AuditRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: 'admin.users.blocked' }) action!: string;
  @ApiProperty({ enum: AUDIT_AREA_KEYS }) area!: string;
  @ApiProperty({ example: 'Users' }) areaLabel!: string;
  @ApiProperty({ example: 'Blocked usr_2f81c0aa', description: 'The event in plain words.' })
  summary!: string;
  @ApiProperty({ enum: ['success', 'failure'] }) outcome!: string;
  @ApiProperty({ type: AuditAdministratorDoc, nullable: true })
  administrator!: AuditAdministratorDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The address typed on a form (sign-in), kept even when no account matches.',
  })
  email!: string | null;
  @ApiProperty({ type: AuditTargetDoc, nullable: true }) target!: AuditTargetDoc | null;
  @ApiProperty({ type: String, nullable: true, example: '102.89.14.7' }) ipAddress!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Lagos, NG' }) location!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Chrome on Windows' })
  device!: string | null;
}

export class AuditDetailDoc extends AuditRowDoc {
  @ApiProperty({ type: String, nullable: true }) userAgent!: string | null;
  @ApiProperty({ type: String, nullable: true }) requestId!: string | null;
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description: 'Stored details. Codes, tokens, passwords and other secrets show as "[hidden]".',
  })
  metadata!: Record<string, unknown> | null;
}

export class AuditPageDoc {
  @ApiProperty({ type: [AuditRowDoc] }) items!: AuditRowDoc[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
}

class KeyLabelDoc {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
}

class AuditFilterAdministratorDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Ada Lovelace' }) fullName!: string;
  @ApiProperty({ example: 'AL' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) photoUrl!: string | null;
}

export class AuditFiltersDoc {
  @ApiProperty({ type: [KeyLabelDoc] }) areas!: KeyLabelDoc[];
  @ApiProperty({ type: [KeyLabelDoc] }) targetTypes!: KeyLabelDoc[];
  @ApiProperty({
    type: [AuditFilterAdministratorDoc],
    description: 'Everyone who appears in the log, A to Z.',
  })
  administrators!: AuditFilterAdministratorDoc[];
}
