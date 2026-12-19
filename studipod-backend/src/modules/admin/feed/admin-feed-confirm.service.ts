import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import type { FeedChallengePurpose } from '../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import type { PermissionKey } from '../permissions/permission-catalogue';
import { AdminFeedAccessService, type AccessPayload } from './admin-feed-access.service';
import {
  AdminFeedActionsService,
  type CodePayload,
  type FeedChangeResult,
} from './admin-feed-actions.service';
import {
  AdminFeedCollectionsService,
  type CollectionCodePayload,
} from './admin-feed-collections.service';
import {
  AdminFeedChallengesService,
  type FeedChallengeView,
} from './admin-feed-challenges.service';
import { AdminFeedStoriesService, type StoryCodePayload } from './admin-feed-stories.service';
import { feedNotAllowed } from './admin-feed.errors';

const NEEDS: Record<FeedChallengePurpose, PermissionKey> = {
  REMOVE: 'feed.act',
  DECIDE: 'feed.act',
  PAUSE: 'feed.posting_access',
  CHANGE_END: 'feed.posting_access',
};

/** The emailed-code step of every sensitive Feed change. */
@Injectable()
export class AdminFeedConfirmService {
  constructor(
    private readonly challenges: AdminFeedChallengesService,
    private readonly actions: AdminFeedActionsService,
    private readonly access: AdminFeedAccessService,
    private readonly collections: AdminFeedCollectionsService,
    private readonly stories: AdminFeedStoriesService,
  ) {}

  /** Checks the code, then makes the change it was for. Permissions are checked again. */
  async confirm(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    const challenge = await this.challenges.verify(admin, challengeId, code, context);
    if (!admin.permissions.includes(NEEDS[challenge.purpose])) throw feedNotAllowed();
    if (challenge.purpose === 'PAUSE' || challenge.purpose === 'CHANGE_END') {
      return this.access.confirmed(admin, challenge.payload as unknown as AccessPayload, context);
    }
    const payload = challenge.payload as unknown as
      CodePayload | CollectionCodePayload | StoryCodePayload;
    if (payload.kind === 'collection') {
      return this.collections.confirmed(admin, payload, context);
    }
    if (payload.kind === 'story') {
      return this.stories.confirmed(admin, payload, context);
    }
    return this.actions.confirmed(admin, payload, context);
  }

  resend(admin: AuthenticatedAdministrator, challengeId: string): Promise<FeedChallengeView> {
    return this.challenges.resend(admin, challengeId);
  }
}
