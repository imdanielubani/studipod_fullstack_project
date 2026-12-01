import { Injectable, Logger } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { AuditOutcome, type Prisma } from '../../../database/prisma/generated/client';

export interface AuditEvent {
  /** Dotted event name, for example "admin.auth.sign_in.failed". */
  readonly action: string;
  readonly outcome: AuditOutcome;
  readonly administratorId?: string | null;
  readonly email?: string | null;
  readonly context?: RequestContext;
  readonly metadata?: Prisma.InputJsonObject;
}

export { AuditOutcome };

/** Append-only audit trail for privileged and security-relevant actions. */
@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(event: AuditEvent): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        action: event.action,
        outcome: event.outcome,
        administratorId: event.administratorId ?? null,
        email: event.email ?? null,
        ipAddress: event.context?.ipAddress ?? null,
        userAgent: event.context?.userAgent ?? null,
        requestId: event.context?.requestId ?? null,
        location: event.context?.location ?? null,
        ...(event.metadata ? { metadata: event.metadata } : {}),
      },
    });
  }

  /**
   * Records without failing the caller. Used on paths that already return an
   * error to the client, where a logging failure must not change the response.
   */
  async recordSafely(event: AuditEvent): Promise<void> {
    try {
      await this.record(event);
    } catch (error: unknown) {
      this.logger.error(
        `Audit event ${event.action} could not be written`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
