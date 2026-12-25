import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { RealtimePublisher } from '../../../websocket/realtime-publisher';
import { countFeedWaiting } from '../feed/feed-waiting';
import { countWaitingFirstReply } from '../support/support-waiting';
import { ADMIN_NOTICE_TYPES as TYPES } from './admin-bell.constants';
import { AdminBell } from './admin-bell.service';

type Person = { readonly firstName: string; readonly lastName: string };
const fullName = (person: Person): string => `${person.firstName} ${person.lastName}`.trim();

/** Readable report reasons, as Moderation shows them. */
const REASONS: Readonly<Record<string, string>> = {
  OFFENSIVE: 'Offensive',
  HARASSMENT: 'Harassment',
  NO_SHOW: 'Did not show up',
  FAKE: 'Fake profile',
  SPAM: 'Spam',
  OTHER: 'Other',
  BLOCKED: 'Blocked by a candidate',
};
const reasonOf = (value: string): string => REASONS[value] ?? 'Other';

export type FeedReportTarget =
  | { readonly type: 'post'; readonly id: string }
  | { readonly type: 'comment'; readonly id: string }
  | { readonly type: 'collection'; readonly id: string }
  | { readonly type: 'story'; readonly id: string };

/**
 * Notices for the admin header bell about new things to look at (one per new item), and the
 * live sidebar counts of Support and Feed. Called after the change is saved; never throws,
 * so the candidate's or administrator's request never fails because of it.
 */
@Injectable()
export class AdminAlerts {
  private readonly logger = new Logger(AdminAlerts.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly bell: AdminBell,
    private readonly realtime: RealtimePublisher,
  ) {}

  /** A candidate sent a ticket: everyone who can see tickets, and the Support badge. */
  async ticketCreated(ticketId: string): Promise<void> {
    await this.safely('ticket created', async () => {
      const ticket = await this.prisma.supportTicket.findUnique({
        where: { id: ticketId },
        select: {
          number: true,
          subject: true,
          user: { select: { firstName: true, lastName: true } },
        },
      });
      if (!ticket) return;
      await this.bell.notifyHolders('tickets.view', {
        type: TYPES.ticketCreated,
        title: `New ticket from ${fullName(ticket.user)}`,
        body: `TCK-${ticket.number}: ${ticket.subject}`,
        link: `/support/${ticketId}`,
      });
    });
    await this.supportChanged();
  }

  /** A ticket was assigned: the agent is told, unless they assigned it to themselves. */
  async ticketAssigned(ticketId: string, agentId: string, byAdminId: string): Promise<void> {
    if (agentId === byAdminId) return;
    await this.safely('ticket assigned', async () => {
      const [ticket, by] = await Promise.all([
        this.prisma.supportTicket.findUnique({
          where: { id: ticketId },
          select: { number: true, subject: true },
        }),
        this.prisma.administrator.findUnique({
          where: { id: byAdminId },
          select: { firstName: true, lastName: true },
        }),
      ]);
      if (!ticket) return;
      await this.bell.notify([agentId], {
        type: TYPES.ticketAssigned,
        title: `TCK-${ticket.number} was assigned to you`,
        body: by ? `${fullName(by)} assigned you: ${ticket.subject}` : ticket.subject,
        link: `/support/${ticketId}`,
      });
    });
  }

  /** A candidate's report (or a block alert) went into a Moderation case. */
  async moderationReported(caseId: string, kind: 'report' | 'block' = 'report'): Promise<void> {
    await this.safely('moderation report', async () => {
      const found = await this.prisma.moderationCase.findUnique({
        where: { id: caseId },
        select: {
          number: true,
          reason: true,
          subject: { select: { firstName: true, lastName: true } },
          _count: { select: { reports: true } },
        },
      });
      if (!found) return;
      const name = fullName(found.subject);
      const reports = found._count.reports;
      await this.bell.notifyHolders('moderation.view', {
        type: kind === 'block' ? TYPES.moderationBlock : TYPES.moderationReport,
        title: kind === 'block' ? `${name} was blocked` : `New report about ${name}`,
        body: `Case ${found.number}: ${reasonOf(found.reason)}${
          reports > 1 ? ` · ${reports} reports` : ''
        }`,
        link: `/moderation/${caseId}`,
      });
    });
  }

  /** A candidate reported a study group. */
  async groupReported(reportId: string): Promise<void> {
    await this.safely('group report', async () => {
      const report = await this.prisma.groupReport.findUnique({
        where: { id: reportId },
        select: { reason: true, groupId: true, group: { select: { name: true } } },
      });
      if (!report) return;
      await this.bell.notifyHolders('groups.view', {
        type: TYPES.groupReport,
        title: `New report about the group ${report.group.name}`,
        body: reasonOf(report.reason),
        link: `/groups/${report.groupId}`,
      });
    });
  }

  /** A candidate reported something in the Feed (their first report of it). */
  async feedReported(target: FeedReportTarget, reason: string): Promise<void> {
    await this.safely('feed report', async () => {
      const found = await this.feedTarget(target);
      if (found) {
        await this.bell.notifyHolders('feed.view', {
          type: TYPES.feedReport,
          title: `New report on ${found.what} by ${found.owner}`,
          body: reason,
          link: found.link,
        });
      }
    });
    await this.feedChanged();
  }

  /** Tickets waiting for a first reply may have changed: the Support badge. */
  async supportChanged(): Promise<void> {
    await this.safely('support summary', async () => {
      this.realtime.supportSummary(await countWaitingFirstReply(this.prisma));
    });
  }

  /** Reported feed items waiting may have changed: the Feed badge. */
  async feedChanged(): Promise<void> {
    await this.safely('feed summary', async () => {
      this.realtime.feedSummary(await countFeedWaiting(this.prisma));
    });
  }

  private async feedTarget(
    target: FeedReportTarget,
  ): Promise<{ what: string; owner: string; link: string } | null> {
    const NAME = { select: { firstName: true, lastName: true } } as const;
    switch (target.type) {
      case 'post': {
        const post = await this.prisma.feedPost.findUnique({
          where: { id: target.id },
          select: { kind: true, author: NAME },
        });
        if (!post) return null;
        const isReel = post.kind === 'REEL';
        return {
          what: isReel ? 'a reel' : 'a post',
          owner: fullName(post.author),
          link: `/feed/${isReel ? 'reels' : 'posts'}/${target.id}`,
        };
      }
      case 'comment': {
        const comment = await this.prisma.feedComment.findUnique({
          where: { id: target.id },
          select: { author: NAME },
        });
        return comment
          ? {
              what: 'a comment',
              owner: fullName(comment.author),
              link: `/feed/comments/${target.id}`,
            }
          : null;
      }
      case 'collection': {
        const collection = await this.prisma.feedCollection.findUnique({
          where: { id: target.id },
          select: { owner: NAME },
        });
        return collection
          ? {
              what: 'a collection',
              owner: fullName(collection.owner),
              link: `/feed/collections/${target.id}`,
            }
          : null;
      }
      case 'story': {
        const story = await this.prisma.feedStory.findUnique({
          where: { id: target.id },
          select: { owner: NAME },
        });
        return story
          ? { what: 'a story', owner: fullName(story.owner), link: `/feed/stories/${target.id}` }
          : null;
      }
    }
  }

  private async safely(what: string, run: () => Promise<void>): Promise<void> {
    try {
      await run();
    } catch (error: unknown) {
      this.logger.error(`Admin alert (${what}) failed: ${String(error)}`);
    }
  }
}
