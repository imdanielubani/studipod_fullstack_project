import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { PrismaService } from '../../database/prisma.service';
import {
  Prisma,
  StudyGroupStatus,
  StudyGroupVisibility,
} from '../../database/prisma/generated/client';
import { REASON_TO_DB } from '../../modules/moderation/moderation.constants';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import type { ReportGroupDto } from './dto/groups.dto';
import { loadGroup, type GroupAccess } from './group-access';
import { alreadyReported, groupNotFound, invalidField, ownerCannotReport } from './groups.errors';
import { GroupsService } from './groups.service';

/**
 * Reporting a whole study group to StudiPod (its name, about or purpose). Members other than
 * the owner can report it, and so can anyone who could find it in Discover. Confidential: the
 * group never learns who reported it. One open report per person per group.
 */
@Injectable()
export class GroupReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: NotificationEvents,
    private readonly groups: GroupsService,
    private readonly alerts: AdminAlerts,
  ) {}

  async report(userId: string, groupId: string, body: ReportGroupDto): Promise<void> {
    const group = await loadGroup(this.prisma, userId, groupId);
    await this.requireReportable(userId, group);
    if (body.reason === 'other' && !body.details) {
      throw invalidField('details', 'required', 'Tell us what happened.');
    }
    let reportId: string;
    try {
      ({ id: reportId } = await this.prisma.groupReport.create({
        data: {
          groupId,
          reporterId: userId,
          reason: REASON_TO_DB[body.reason],
          details: body.details ?? null,
        },
        select: { id: true },
      }));
    } catch (error: unknown) {
      // The partial unique index keeps one open report per person per group.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyReported();
      }
      throw error;
    }
    await this.events.groupReportsChanged();
    await this.alerts.groupReported(reportId);
    if (body.alsoLeave && group.role) await this.groups.leave(userId, groupId);
  }

  /**
   * Members other than the owner; anyone else only for an active open group (what Discover
   * shows) and without a block either way with its owner. Everything else is a 404, as when
   * opening the group.
   */
  private async requireReportable(userId: string, group: GroupAccess): Promise<void> {
    if (group.role === 'owner') throw ownerCannotReport();
    if (group.role) return;
    const isPublic =
      group.status === StudyGroupStatus.ACTIVE && group.visibility === StudyGroupVisibility.OPEN;
    if (!isPublic) throw groupNotFound();
    if (await this.groups.ownerBlocksEitherWay(userId, group.id)) throw groupNotFound();
  }
}
