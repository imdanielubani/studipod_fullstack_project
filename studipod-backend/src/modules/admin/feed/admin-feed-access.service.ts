import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminFeedChallengesService,
  type FeedChallengeView,
} from './admin-feed-challenges.service';
import {
  AdminFeedRecorder,
  TOLD_EVERYWHERE,
  formatLongDay,
  fullNameOf,
} from './admin-feed-recorder.service';
import type { FeedChangeResult } from './admin-feed-actions.service';
import { FEED_AUDIT as AUDIT, FEED_RULES as RULES, type PauseDays } from './admin-feed.constants';
import { feedInvalidField, feedInvalidState, feedItemNotFound } from './admin-feed.errors';

/** Payload of an emailed-code pause change, read back when the code is confirmed. */
export type AccessPayload =
  | {
      readonly kind: 'pause';
      readonly personId: string;
      readonly days: PauseDays;
      readonly reason: string;
    }
  | {
      readonly kind: 'changeEnd';
      readonly pauseId: string;
      readonly until: string;
      readonly reason: string;
    };

const PERSON = { select: { id: true, firstName: true, lastName: true } } as const;

/**
 * Feed › Posting access: pausing someone's posting (or moving the end of their pause), and
 * ending it early. A paused person can still read, like and save. Pausing and changing the
 * end need the emailed code.
 */
@Injectable()
export class AdminFeedAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recorder: AdminFeedRecorder,
    private readonly challenges: AdminFeedChallengesService,
  ) {}

  async pause(
    admin: AuthenticatedAdministrator,
    input: { personId: string; days: PauseDays; reason: string },
    context: RequestContext,
  ): Promise<{ challenge: FeedChallengeView }> {
    const person = await this.person(input.personId);
    requireReason(input.reason);
    const payload: AccessPayload = { kind: 'pause', ...input };
    return {
      challenge: await this.challenges.start(
        admin,
        'PAUSE',
        payload,
        `pausing ${possessive(fullNameOf(person))} posting`,
        context,
      ),
    };
  }

  async changeEnd(
    admin: AuthenticatedAdministrator,
    pauseId: string,
    input: { until: string; reason: string },
    context: RequestContext,
  ): Promise<{ challenge: FeedChallengeView }> {
    const pause = await this.activePause(pauseId);
    requireReason(input.reason);
    checkUntil(new Date(input.until), new Date());
    const payload: AccessPayload = { kind: 'changeEnd', pauseId: pause.id, ...input };
    return {
      challenge: await this.challenges.start(
        admin,
        'CHANGE_END',
        payload,
        `changing when ${fullNameOf(pause.user)} can post again`,
        context,
      ),
    };
  }

  /** Ends a pause early. No code: it gives posting back. */
  async restore(
    admin: AuthenticatedAdministrator,
    pauseId: string,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    requireReason(reason);
    const pause = await this.activePause(pauseId);
    const now = new Date();
    const activityId = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.feedPostingPause.updateMany({
        where: { id: pause.id, endedAt: null, until: { gt: now } },
        data: { endedAt: now, endedById: admin.id, endReason: reason },
      });
      if (count === 0) throw feedInvalidState('This pause has already ended.');
      return this.recorder.log(tx, admin, {
        area: 'ACCESS',
        action: 'Posting restored',
        target: fullNameOf(pause.user),
        itemId: null,
        personId: pause.userId,
        reason,
        detail: 'Early',
        told: TOLD_EVERYWHERE,
        confirmedWithCode: false,
      });
    });
    await this.recorder.finish(admin, context, AUDIT.postingRestored, { personId: pause.userId }, [
      {
        key: 'feed.posting-restored',
        userIds: [pause.userId],
        ref: { feedActivityId: activityId, feedPauseId: pause.id },
      },
    ]);
    return { area: 'access', id: pause.id };
  }

  /** Carries out a pause or a new end date once its code is confirmed. */
  async confirmed(
    admin: AuthenticatedAdministrator,
    payload: AccessPayload,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    const now = new Date();
    if (payload.kind === 'pause') {
      const person = await this.person(payload.personId);
      const { pauseId, activityId } = await this.prisma.$transaction((tx) =>
        this.recorder.pause(tx, admin, person, payload.days, payload.reason, now),
      );
      await this.recorder.finish(
        admin,
        context,
        AUDIT.postingPaused,
        { personId: person.id, days: payload.days },
        [
          {
            key: 'feed.posting-paused',
            userIds: [person.id],
            ref: { feedActivityId: activityId, feedPauseId: pauseId },
          },
        ],
      );
      return { area: 'access', id: pauseId };
    }
    const pause = await this.activePause(payload.pauseId);
    const until = new Date(payload.until);
    checkUntil(until, now);
    const activityId = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.feedPostingPause.updateMany({
        where: { id: pause.id, endedAt: null, until: { gt: now } },
        data: { until },
      });
      if (count === 0) throw feedInvalidState('This pause has already ended.');
      return this.recorder.log(tx, admin, {
        area: 'ACCESS',
        action: 'Changed pause end',
        target: fullNameOf(pause.user),
        itemId: null,
        personId: pause.userId,
        reason: payload.reason,
        detail: `Until ${formatLongDay(until)}`,
        told: TOLD_EVERYWHERE,
        confirmedWithCode: true,
      });
    });
    await this.recorder.finish(
      admin,
      context,
      AUDIT.pauseChanged,
      { personId: pause.userId, until: until.toISOString() },
      [
        {
          key: 'feed.pause-changed',
          userIds: [pause.userId],
          ref: { feedActivityId: activityId, feedPauseId: pause.id },
        },
      ],
    );
    return { area: 'access', id: pause.id };
  }

  private async person(id: string) {
    const person = isUuid(id)
      ? await this.prisma.user.findUnique({ where: { id }, ...PERSON })
      : null;
    if (!person) throw feedItemNotFound('We couldn’t find this candidate.');
    return person;
  }

  private async activePause(id: string) {
    const pause = isUuid(id)
      ? await this.prisma.feedPostingPause.findUnique({
          where: { id },
          select: { id: true, userId: true, until: true, endedAt: true, user: PERSON },
        })
      : null;
    if (!pause) throw feedItemNotFound('We couldn’t find this pause.');
    if (pause.endedAt || pause.until <= new Date()) {
      throw feedInvalidState('This pause has already ended.');
    }
    return pause;
  }
}

function requireReason(reason: string): void {
  if (reason.trim().length < RULES.reasonMin) {
    throw feedInvalidField('reason', 'required', 'Enter a reason before you continue.');
  }
}

/** After now and no more than a year away. */
function checkUntil(until: Date, now: Date): void {
  if (Number.isNaN(until.getTime()) || until <= now) {
    throw feedInvalidField('until', 'not_future', 'Choose a date after today.');
  }
  if (until.getTime() > now.getTime() + RULES.maxPauseDays * RULES.dayMs) {
    throw feedInvalidField('until', 'too_far', 'Choose a date within a year.');
  }
}

function possessive(name: string): string {
  return name.endsWith('s') ? `${name}’` : `${name}’s`;
}
