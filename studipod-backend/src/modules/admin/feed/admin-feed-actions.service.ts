import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type {
  FeedActivityArea,
  FeedItemStatus,
  FeedTargetType,
  Prisma,
} from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminFeedChallengesService,
  type FeedChallengeView,
} from './admin-feed-challenges.service';
import {
  AdminFeedRecorder,
  TOLD_EVERYWHERE,
  TOLD_IN_APP,
  type FeedNoticeKey,
  type PendingNotice,
} from './admin-feed-recorder.service';
import {
  DECISIONS_FOR,
  DECISION_TO_DB,
  FEED_AUDIT as AUDIT,
  FEED_RULES as RULES,
  decisionLabel,
  itemNumber,
  type DecisionKind,
} from './admin-feed.constants';
import {
  feedAlreadyDecided,
  feedInvalidField,
  feedInvalidState,
  feedItemNotFound,
} from './admin-feed.errors';

export type ItemArea = 'posts' | 'reels' | 'comments' | 'photos';
export type ContentAction =
  'hide' | 'unhide' | 'remove' | 'restore' | 'approve' | 'decline' | 'commentsOff' | 'commentsOn';
export type CommentAction = 'remove' | 'restore' | 'dismiss';
export type PhotoAction = 'remove' | 'restore' | 'dismiss' | 'askDescription';

/** What changed: the dashboard reloads the lists and that item. */
export interface FeedChangeResult {
  readonly area: ItemArea | 'access';
  readonly id: string;
}
export type FeedChangeResponse = FeedChangeResult | { readonly challenge: FeedChallengeView };

/** One kind of change: which statuses it starts from, where it ends and how it's recorded. */
interface ActionRule {
  readonly from: readonly FeedItemStatus[];
  /** The new status; undefined keeps it (comments on and off). */
  readonly to?: FeedItemStatus;
  readonly commentsOff?: boolean;
  /** "Hid" in "Hid post". */
  readonly verb: string;
  /** "Hidden" in "Hidden by Daniel Ubani". */
  readonly history: string;
  readonly notice: FeedNoticeKey | null;
  readonly needsReason: boolean;
  /** Ends the open reports (and tells the people who sent them). */
  readonly closesReports: boolean;
  /** Who hid or removed it is kept; going back to live clears it. */
  readonly moderation: 'set' | 'clear' | 'keep';
  /** Not possible from this status: the message. */
  readonly blocked: string;
}

const EMAILED: ReadonlySet<FeedNoticeKey> = new Set(['feed.removed']);
const toldBy = (notice: FeedNoticeKey | null) =>
  notice === null ? null : EMAILED.has(notice) ? TOLD_EVERYWHERE : TOLD_IN_APP;

const CONTENT_RULES: Record<ContentAction, ActionRule> = {
  hide: {
    from: ['LIVE'],
    to: 'HIDDEN',
    verb: 'Hid',
    history: 'Hidden',
    notice: 'feed.hidden',
    needsReason: true,
    closesReports: true,
    moderation: 'set',
    blocked: 'Only live items can be hidden.',
  },
  unhide: {
    from: ['HIDDEN'],
    to: 'LIVE',
    verb: 'Unhid',
    history: 'Unhidden',
    notice: 'feed.restored',
    needsReason: true,
    closesReports: false,
    moderation: 'clear',
    blocked: 'This isn’t hidden.',
  },
  remove: {
    from: ['LIVE'],
    to: 'REMOVED',
    verb: 'Removed',
    history: 'Removed',
    notice: 'feed.removed',
    needsReason: true,
    closesReports: true,
    moderation: 'set',
    blocked: 'Only live items can be removed.',
  },
  restore: {
    from: ['REMOVED'],
    to: 'LIVE',
    verb: 'Restored',
    history: 'Restored',
    notice: 'feed.restored',
    needsReason: true,
    closesReports: false,
    moderation: 'clear',
    blocked: 'This isn’t removed.',
  },
  approve: {
    from: ['HELD'],
    to: 'LIVE',
    verb: 'Approved',
    history: 'Approved',
    notice: 'feed.approved',
    needsReason: false,
    closesReports: false,
    moderation: 'clear',
    blocked: 'This isn’t waiting for review.',
  },
  decline: {
    from: ['HELD'],
    to: 'REMOVED',
    verb: 'Declined',
    history: 'Declined',
    notice: 'feed.declined',
    needsReason: true,
    closesReports: true,
    moderation: 'set',
    blocked: 'This isn’t waiting for review.',
  },
  commentsOff: {
    from: ['LIVE'],
    commentsOff: true,
    verb: 'Turned off comments on',
    history: 'Comments turned off',
    notice: 'feed.comments-off',
    needsReason: false,
    closesReports: false,
    moderation: 'keep',
    blocked: 'Comments can only be changed on live items.',
  },
  commentsOn: {
    from: ['LIVE'],
    commentsOff: false,
    verb: 'Turned on comments on',
    history: 'Comments turned on',
    notice: 'feed.comments-on',
    needsReason: false,
    closesReports: false,
    moderation: 'keep',
    blocked: 'Comments can only be changed on live items.',
  },
};

const COMMENT_RULES: Record<Exclude<CommentAction, 'dismiss'>, ActionRule> = {
  remove: { ...CONTENT_RULES.remove, blocked: 'This comment is already removed.' },
  restore: { ...CONTENT_RULES.restore, blocked: 'This comment isn’t removed.' },
};

const PHOTO_RULES: Record<'remove' | 'restore', ActionRule> = {
  remove: {
    ...CONTENT_RULES.remove,
    from: ['LIVE', 'HELD'],
    blocked: 'This photo is already removed.',
  },
  restore: { ...CONTENT_RULES.restore, blocked: 'This photo isn’t removed.' },
};

/** Payload of an emailed-code change, read back when the code is confirmed. */
export type CodePayload =
  | { readonly kind: 'content'; readonly id: string; readonly reason: string }
  | { readonly kind: 'comment'; readonly id: string; readonly reason: string }
  | {
      readonly kind: 'decide';
      readonly area: ItemArea;
      readonly id: string;
      readonly decision: DecisionKind;
      readonly tellAuthor: boolean;
      readonly reason: string;
    };

interface Target {
  readonly area: ItemArea;
  readonly type: FeedTargetType;
  readonly id: string;
  readonly number: string;
  readonly noun: 'post' | 'reel' | 'comment' | 'photo';
  readonly activityArea: FeedActivityArea;
  readonly status: FeedItemStatus;
  readonly author: { id: string; firstName: string; lastName: string };
  /** "POST-3121", or "IMG ward-list.jpg" for photos. */
  readonly activityTarget: string;
  readonly openReports: number;
}

const AUTHOR = { select: { id: true, firstName: true, lastName: true } } as const;
const OPEN = { where: { resolvedAt: null }, select: { id: true } } as const;

/**
 * Hide, remove, restore, approve, decline and the rest on posts, reels, comments and photos,
 * and decisions on reports. Removing a post, reel or comment and every decision need the
 * emailed code; the change is made when the code is confirmed.
 */
@Injectable()
export class AdminFeedActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recorder: AdminFeedRecorder,
    private readonly challenges: AdminFeedChallengesService,
  ) {}

  // ─── Posts and reels ───────────────────────────────────────────────────────────────────

  async content(
    admin: AuthenticatedAdministrator,
    id: string,
    action: ContentAction,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResponse> {
    const rule = CONTENT_RULES[action];
    const target = await this.target('posts', id);
    checkRule(rule, target, reason);
    if (action === 'remove') {
      const payload: CodePayload = { kind: 'content', id: target.id, reason };
      return {
        challenge: await this.challenges.start(
          admin,
          'REMOVE',
          payload,
          `removing ${target.number}`,
          context,
        ),
      };
    }
    return this.apply(admin, target, rule, reason, false, context);
  }

  // ─── Comments ──────────────────────────────────────────────────────────────────────────

  async comment(
    admin: AuthenticatedAdministrator,
    id: string,
    action: CommentAction,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResponse> {
    const target = await this.target('comments', id);
    if (action === 'dismiss') return this.dismiss(admin, target, reason, context);
    const rule = COMMENT_RULES[action];
    checkRule(rule, target, reason);
    if (action === 'remove') {
      const payload: CodePayload = { kind: 'comment', id: target.id, reason };
      return {
        challenge: await this.challenges.start(
          admin,
          'REMOVE',
          payload,
          `removing ${target.number}`,
          context,
        ),
      };
    }
    return this.apply(admin, target, rule, reason, false, context);
  }

  // ─── Photos ────────────────────────────────────────────────────────────────────────────

  async photo(
    admin: AuthenticatedAdministrator,
    id: string,
    action: PhotoAction,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    const target = await this.target('photos', id);
    if (action === 'dismiss') return this.dismiss(admin, target, reason, context);
    if (action === 'askDescription') return this.askDescription(admin, target, reason, context);
    const rule = PHOTO_RULES[action];
    checkRule(rule, target, reason);
    return this.apply(admin, target, rule, reason, false, context);
  }

  // ─── Decisions ─────────────────────────────────────────────────────────────────────────

  async decide(
    admin: AuthenticatedAdministrator,
    area: ItemArea,
    id: string,
    input: { decision: DecisionKind; tellAuthor: boolean; reason: string },
    context: RequestContext,
  ): Promise<{ challenge: FeedChallengeView }> {
    const target = await this.target(area, id);
    checkDecision(target, input.decision, input.reason);
    const payload: CodePayload = {
      kind: 'decide',
      area: target.area,
      id: target.id,
      decision: input.decision,
      tellAuthor: target.noun === 'post' ? true : input.tellAuthor,
      reason: input.reason,
    };
    return {
      challenge: await this.challenges.start(
        admin,
        'DECIDE',
        payload,
        `your decision on ${target.number}`,
        context,
      ),
    };
  }

  /** Carries out a removal or decision once its code is confirmed. */
  async confirmed(
    admin: AuthenticatedAdministrator,
    payload: CodePayload,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    if (payload.kind === 'decide') {
      const target = await this.target(payload.area, payload.id);
      checkDecision(target, payload.decision, payload.reason);
      return this.applyDecision(admin, target, payload, context);
    }
    const target = await this.target(payload.kind === 'content' ? 'posts' : 'comments', payload.id);
    const rule = payload.kind === 'content' ? CONTENT_RULES.remove : COMMENT_RULES.remove;
    checkRule(rule, target, payload.reason);
    return this.apply(admin, target, rule, payload.reason, true, context);
  }

  // ─── Applying ──────────────────────────────────────────────────────────────────────────

  private async apply(
    admin: AuthenticatedAdministrator,
    target: Target,
    rule: ActionRule,
    reason: string,
    withCode: boolean,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    const now = new Date();
    const { activityId, reporters } = await this.prisma.$transaction(async (tx) => {
      await this.setStatus(tx, target, rule, admin, reason, now);
      const reporters = rule.closesReports
        ? await this.recorder.resolveReports(tx, reportWhere(target), now)
        : [];
      if (target.type === 'POST' && rule.history === 'Approved') {
        // A first post goes live now: its 24 hours in the feed start from approval.
        await tx.feedPost.updateMany({
          where: { id: target.id, publishedAt: null },
          data: { publishedAt: now },
        });
      }
      if (target.type === 'POST' && (rule.history === 'Approved' || rule.history === 'Declined')) {
        await tx.feedPhoto.updateMany({
          where: { postId: target.id, status: 'HELD' },
          data: { status: rule.to ?? 'LIVE' },
        });
      }
      const activityId = await this.recorder.log(tx, admin, {
        area: target.activityArea,
        action: `${rule.verb} ${target.noun}`,
        target: target.activityTarget,
        itemId: target.id,
        personId: target.author.id,
        reason,
        told: toldBy(rule.notice),
        confirmedWithCode: withCode,
        historyWord: rule.history,
        historyDetail: reason || 'No reason needed.',
      });
      return { activityId, reporters };
    });
    const ref = { feedActivityId: activityId };
    await this.recorder.finish(
      admin,
      context,
      AUDIT.changed,
      { item: target.number, action: `${rule.verb} ${target.noun}` },
      [
        ...(rule.notice ? [{ key: rule.notice, userIds: [target.author.id], ref }] : []),
        { key: 'feed.report-reviewed', userIds: reporters, ref },
      ],
    );
    return { area: target.area, id: target.id };
  }

  /** Changes the status only if it is still what the rule starts from. */
  private async setStatus(
    tx: Prisma.TransactionClient,
    target: Target,
    rule: ActionRule,
    admin: AuthenticatedAdministrator,
    reason: string,
    now: Date,
  ): Promise<void> {
    const data = {
      ...(rule.to ? { status: rule.to } : {}),
      ...(rule.moderation === 'set'
        ? { moderatedById: admin.id, moderatedAt: now, moderationReason: reason }
        : rule.moderation === 'clear'
          ? { moderatedById: null, moderatedAt: null, moderationReason: null }
          : {}),
    };
    const where = { id: target.id, status: { in: [...rule.from] } };
    const { count } =
      target.type === 'POST'
        ? await tx.feedPost.updateMany({
            where,
            data: {
              ...data,
              ...(rule.commentsOff !== undefined ? { commentsOff: rule.commentsOff } : {}),
            },
          })
        : target.type === 'COMMENT'
          ? await tx.feedComment.updateMany({ where, data })
          : await tx.feedPhoto.updateMany({ where, data });
    if (count === 0) throw feedInvalidState(rule.blocked);
  }

  private async dismiss(
    admin: AuthenticatedAdministrator,
    target: Target,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    requireReason(reason);
    if (target.status !== 'LIVE' || target.openReports === 0) throw feedAlreadyDecided();
    const now = new Date();
    const { activityId, reporters } = await this.prisma.$transaction(async (tx) => {
      const reporters = await this.recorder.resolveReports(tx, reportWhere(target), now);
      if (reporters.length === 0) throw feedAlreadyDecided();
      const activityId = await this.recorder.log(tx, admin, {
        area: target.activityArea,
        action: 'Dismissed reports',
        target: target.activityTarget,
        itemId: target.id,
        personId: target.author.id,
        reason,
        told: null,
        confirmedWithCode: false,
        historyWord: 'Reports dismissed',
        historyDetail: reason,
      });
      return { activityId, reporters };
    });
    await this.recorder.finish(
      admin,
      context,
      AUDIT.changed,
      { item: target.number, action: 'Dismissed reports' },
      [{ key: 'feed.report-reviewed', userIds: reporters, ref: { feedActivityId: activityId } }],
    );
    return { area: target.area, id: target.id };
  }

  private async askDescription(
    admin: AuthenticatedAdministrator,
    target: Target,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    if (target.status === 'REMOVED') throw feedInvalidState('This photo is removed.');
    const now = new Date();
    const activityId = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.feedPhoto.updateMany({
        where: { id: target.id, description: null, status: { not: 'REMOVED' } },
        data: { descriptionAskedAt: now },
      });
      if (count === 0) throw feedInvalidState('This photo already has a description.');
      return this.recorder.log(tx, admin, {
        area: 'PHOTOS',
        action: 'Asked to describe',
        target: target.activityTarget,
        itemId: target.id,
        personId: target.author.id,
        reason: reason || 'Photos need a description for screen readers.',
        told: TOLD_IN_APP,
        confirmedWithCode: false,
        historyWord: 'Asked for a description',
        historyDetail: reason || 'No reason needed.',
      });
    });
    await this.recorder.finish(
      admin,
      context,
      AUDIT.changed,
      { item: target.number, action: 'Asked to describe' },
      [
        {
          key: 'feed.describe-photo',
          userIds: [target.author.id],
          ref: { feedActivityId: activityId },
        },
      ],
    );
    return { area: 'photos', id: target.id };
  }

  private async applyDecision(
    admin: AuthenticatedAdministrator,
    target: Target,
    input: Extract<CodePayload, { kind: 'decide' }>,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    const now = new Date();
    const takesDown = input.decision === 'remove' || input.decision === 'removeAndPause';
    const label = decisionLabel(input.decision, target.noun);
    const result = await this.prisma.$transaction(async (tx) => {
      if (input.decision !== 'dismiss') {
        const rule: ActionRule = takesDown
          ? { ...CONTENT_RULES.remove, from: ['LIVE'] }
          : CONTENT_RULES.hide;
        await this.setStatus(tx, target, rule, admin, input.reason, now);
      }
      const decision = await tx.feedDecision.create({
        data: {
          targetType: target.type,
          ...targetIds(target),
          kind: DECISION_TO_DB[input.decision],
          reason: input.reason,
          tellAuthor: input.tellAuthor,
          decidedById: admin.id,
        },
        select: { id: true },
      });
      const reporters = await this.recorder.resolveReports(
        tx,
        reportWhere(target),
        now,
        decision.id,
      );
      if (reporters.length === 0) throw feedAlreadyDecided();
      const activityId = await this.recorder.log(tx, admin, {
        area: target.activityArea,
        action:
          input.decision === 'dismiss'
            ? 'Dismissed reports'
            : input.decision === 'hide'
              ? `Hid ${target.noun}`
              : `Removed ${target.noun}`,
        target: target.activityTarget,
        itemId: target.id,
        personId: target.author.id,
        reason: input.reason,
        told: input.tellAuthor && input.decision !== 'dismiss' ? TOLD_EVERYWHERE : null,
        confirmedWithCode: true,
        historyWord: 'Decided',
        historyDetail: `${label}. ${input.reason}`,
      });
      const pause =
        input.decision === 'removeAndPause'
          ? await this.recorder.pause(
              tx,
              admin,
              target.author,
              RULES.decisionPauseDays,
              input.reason,
              now,
            )
          : null;
      return { activityId, reporters, pause };
    });
    const ref = { feedActivityId: result.activityId };
    const notices: PendingNotice[] = [
      { key: 'feed.report-reviewed', userIds: result.reporters, ref },
    ];
    if (input.tellAuthor && input.decision !== 'dismiss') {
      notices.push({
        key: input.decision === 'hide' ? 'feed.hidden' : 'feed.removed',
        userIds: [target.author.id],
        ref,
      });
    }
    if (result.pause) {
      notices.push({
        key: 'feed.posting-paused',
        userIds: [target.author.id],
        ref: { feedActivityId: result.pause.activityId, feedPauseId: result.pause.pauseId },
      });
    }
    await this.recorder.finish(
      admin,
      context,
      AUDIT.decided,
      { item: target.number, decision: input.decision, tellAuthor: input.tellAuthor },
      notices,
    );
    return { area: target.area, id: target.id };
  }

  // ─── Loading ───────────────────────────────────────────────────────────────────────────

  /** The item and its author. For 'posts', a post or a reel. */
  private async target(area: ItemArea, id: string): Promise<Target> {
    if (!isUuid(id)) throw feedItemNotFound();
    if (area === 'posts' || area === 'reels') {
      const post = await this.prisma.feedPost.findUnique({
        where: { id },
        select: {
          id: true,
          number: true,
          kind: true,
          status: true,
          author: AUTHOR,
          reports: OPEN,
        },
      });
      if (!post) throw feedItemNotFound();
      const isReel = post.kind === 'REEL';
      if (area === 'reels' && !isReel) throw feedItemNotFound();
      const number = itemNumber(isReel ? 'REEL' : 'POST', post.number);
      return {
        area: isReel ? 'reels' : 'posts',
        type: 'POST',
        id: post.id,
        number,
        noun: isReel ? 'reel' : 'post',
        activityArea: isReel ? 'REELS' : 'POSTS',
        status: post.status,
        author: post.author,
        activityTarget: number,
        openReports: post.reports.length,
      };
    }
    if (area === 'comments') {
      const comment = await this.prisma.feedComment.findUnique({
        where: { id },
        select: { id: true, number: true, status: true, author: AUTHOR, reports: OPEN },
      });
      if (!comment) throw feedItemNotFound('We couldn’t find this comment.');
      const number = itemNumber('COMMENT', comment.number);
      return {
        area: 'comments',
        type: 'COMMENT',
        id: comment.id,
        number,
        noun: 'comment',
        activityArea: 'COMMENTS',
        status: comment.status,
        author: comment.author,
        activityTarget: number,
        openReports: comment.reports.length,
      };
    }
    const photo = await this.prisma.feedPhoto.findUnique({
      where: { id },
      select: {
        id: true,
        number: true,
        status: true,
        fileName: true,
        post: { select: { author: AUTHOR } },
        reports: OPEN,
      },
    });
    if (!photo) throw feedItemNotFound('We couldn’t find this photo.');
    return {
      area: 'photos',
      type: 'PHOTO',
      id: photo.id,
      number: itemNumber('PHOTO', photo.number),
      noun: 'photo',
      activityArea: 'PHOTOS',
      status: photo.status,
      author: photo.post.author,
      activityTarget: `IMG ${photo.fileName}`,
      openReports: photo.reports.length,
    };
  }
}

// ─── Rules ───────────────────────────────────────────────────────────────────────────────

function requireReason(reason: string): void {
  if (reason.trim().length < RULES.reasonMin) {
    throw feedInvalidField('reason', 'required', 'Enter a reason before you continue.');
  }
}

function checkRule(rule: ActionRule, target: Target, reason: string): void {
  if (rule.needsReason) requireReason(reason);
  if (!rule.from.includes(target.status)) throw feedInvalidState(rule.blocked);
}

function checkDecision(target: Target, decision: DecisionKind, reason: string): void {
  requireReason(reason);
  if (!DECISIONS_FOR[target.noun].includes(decision)) {
    throw feedInvalidField(
      'decision',
      'not_allowed',
      `That decision isn’t available for a ${target.noun}.`,
    );
  }
  if (target.status !== 'LIVE' || target.openReports === 0) throw feedAlreadyDecided();
}

function targetIds(target: Target): { postId?: string; commentId?: string; photoId?: string } {
  if (target.type === 'POST') return { postId: target.id };
  if (target.type === 'COMMENT') return { commentId: target.id };
  return { photoId: target.id };
}

function reportWhere(target: Target): Prisma.FeedReportWhereInput {
  return targetIds(target);
}
