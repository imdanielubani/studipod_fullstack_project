import { ApiProperty } from '@nestjs/swagger';
import {
  ACCESS_STATUSES,
  COLLECTION_STATUSES,
  COMMENT_STATUSES,
  CONTENT_KINDS,
  CONTENT_STATUSES,
  DECISION_KINDS,
  PHOTO_STATUSES,
  STORY_STATUSES,
} from '../admin-feed.constants';

// Swagger shapes of admin Feed responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-17T09:12:00.000Z';
const AREAS = ['posts', 'reels', 'comments', 'photos', 'collections', 'stories', 'access'] as const;
const LINK_AREAS = ['posts', 'reels', 'comments', 'photos', 'collections', 'stories'] as const;

const LINK = 'https://files.studipod.com/feed/…?X-Amz-Signature=…';

export class FeedMediaDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: ['photo', 'video'] }) kind!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: LINK,
    description: 'Signed, opens the file for a few minutes. Null when file storage is off.',
  })
  url!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Videos: the cover still.' })
  posterUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Handwritten notes.' }) alt!: string | null;
  @ApiProperty({ example: false, description: 'Removed by an administrator.' })
  isRemoved!: boolean;
}

export class FeedVideoDoc {
  @ApiProperty({ type: String, nullable: true, example: LINK }) url!: string | null;
  @ApiProperty({ type: String, nullable: true }) posterUrl!: string | null;
  @ApiProperty({ example: 0, description: 'Candidates see it from here (ms).' })
  startMs!: number;
  @ApiProperty({ type: Number, nullable: true, example: 42000, description: 'To here (ms).' })
  endMs!: number | null;
}

export class FeedPersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Kelly' }) fullName!: string;
  @ApiProperty({ example: 's••••@g••••.com', description: 'Masked.' }) email!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
  @ApiProperty({ example: 'Final FRCA', description: 'Their main exam, or "No exam yet".' })
  exam!: string;
  @ApiProperty({ example: 'Medical doctor', description: 'Or "Not given".' }) profession!: string;
  @ApiProperty({ example: 'Oct 2026' }) joined!: string;
  @ApiProperty({
    example: 2,
    description:
      'Reports on their posts, reels, comments, photos and collections, other than this item’s.',
  })
  earlierReports!: number;
  @ApiProperty({ example: 14, description: 'Posts and reels they shared.' }) posts!: number;
}

export class FeedModerationDoc {
  @ApiProperty({ example: 'Daniel Ubani' }) by!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ example: 'Shares answers to a live exam.' }) reason!: string;
}

export class FeedReportDoc {
  @ApiProperty({ example: 'Sharing questions from a live exam', description: 'The most common.' })
  reason!: string;
  @ApiProperty({ example: AT, description: 'The first open report (or the first report).' })
  firstAt!: string;
  @ApiProperty({ example: AT, description: '4 hours after firstAt.' }) dueAt!: string;
  @ApiProperty({
    type: [String],
    description: 'What people wrote, newest first. Who reported is never shown.',
  })
  notes!: string[];
}

export class FeedDecisionDoc {
  @ApiProperty({ enum: DECISION_KINDS }) kind!: string;
  @ApiProperty({ example: 'Remove post and pause posting for 7 days' }) label!: string;
  @ApiProperty({ example: 'Sells exam answers.' }) reason!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) by!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ example: true }) toldAuthor!: boolean;
}

export class FeedHistoryDoc {
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ example: 'Hidden by Daniel Ubani' }) title!: string;
  @ApiProperty({ example: 'Shares answers to a live exam.' }) detail!: string;
}

class ReviewableDoc {
  @ApiProperty({ example: 3, description: 'Every report, handled or not.' }) reports!: number;
  @ApiProperty({ type: FeedReportDoc, nullable: true }) report!: FeedReportDoc | null;
  @ApiProperty({ example: false, description: 'Reported and past dueAt.' }) isOverdue!: boolean;
  @ApiProperty({ type: FeedModerationDoc, nullable: true, description: 'Who hid or removed it.' })
  moderation!: FeedModerationDoc | null;
  @ApiProperty({ type: FeedDecisionDoc, nullable: true }) decision!: FeedDecisionDoc | null;
  @ApiProperty({
    type: [FeedHistoryDoc],
    description: 'Oldest first. Empty in lists; filled on the item.',
  })
  history!: FeedHistoryDoc[];
}

export class FeedContentDoc extends ReviewableDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: CONTENT_KINDS }) kind!: string;
  @ApiProperty({ example: 'POST-3121' }) number!: string;
  @ApiProperty({ example: 'Anyone have the cardiac physiology notes?' }) text!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Question' }) category!: string | null;
  @ApiProperty({ example: 2 }) photoCount!: number;
  @ApiProperty({ type: String, nullable: true, example: '0:58', description: 'Reels only.' })
  duration!: string | null;
  @ApiProperty({ type: FeedPersonDoc }) author!: FeedPersonDoc;
  @ApiProperty({
    example: 'Final FRCA',
    description:
      'An exam name (the first, when shared with several), "Study partners" or "Everyone".',
  })
  sharedWith!: string;
  @ApiProperty({ example: AT }) postedAt!: string;
  @ApiProperty({
    enum: CONTENT_STATUSES,
    description: 'reported: live with reports waiting for a decision.',
  })
  status!: string;
  @ApiProperty({ example: false }) commentsOff!: boolean;
  @ApiProperty({ type: [FeedMediaDoc], description: 'Photos and videos, in order.' })
  media!: FeedMediaDoc[];
  @ApiProperty({ type: FeedVideoDoc, nullable: true, description: 'Reels only.' })
  video!: FeedVideoDoc | null;
}

export class FeedCommentDoc extends ReviewableDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'COMMENT-8841' }) number!: string;
  @ApiProperty({ example: 'Great notes, thank you.' }) text!: string;
  @ApiProperty({ type: FeedPersonDoc }) author!: FeedPersonDoc;
  @ApiProperty({ example: ID, description: 'The post or reel it is on.' }) postId!: string;
  @ApiProperty({ example: 'Tobi Okonkwo', description: 'Whose post or reel it is on.' })
  onOwner!: string;
  @ApiProperty({ enum: CONTENT_KINDS }) onKind!: string;
  @ApiProperty({ example: AT }) postedAt!: string;
  @ApiProperty({ enum: COMMENT_STATUSES }) status!: string;
}

export class FeedPhotoDoc extends ReviewableDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'PHOTO-5530' }) number!: string;
  @ApiProperty({ example: 'ward-list-2.jpg' }) fileName!: string;
  @ApiProperty({ example: ID }) postId!: string;
  @ApiProperty({ example: 'POST-3121' }) postNumber!: string;
  @ApiProperty({ example: 'My revision wall for this week.' }) postText!: string;
  @ApiProperty({ example: 1 }) position!: number;
  @ApiProperty({ example: 3 }) ofPhotos!: number;
  @ApiProperty({ type: FeedPersonDoc }) author!: FeedPersonDoc;
  @ApiProperty({ example: 'Everyone' }) sharedWith!: string;
  @ApiProperty({ type: String, nullable: true, description: 'Null: no description yet.' })
  description!: string | null;
  @ApiProperty({ example: 2.1 }) sizeMb!: number;
  @ApiProperty({ example: AT }) postedAt!: string;
  @ApiProperty({ enum: PHOTO_STATUSES }) status!: string;
  @ApiProperty({ type: String, nullable: true, example: AT }) descriptionAskedAt!: string | null;
  @ApiProperty({ enum: ['photo', 'video'] }) kind!: string;
  @ApiProperty({ type: String, nullable: true, example: LINK, description: 'Signed, short-lived.' })
  url!: string | null;
  @ApiProperty({ type: String, nullable: true }) posterUrl!: string | null;
}

export class FeedCollectionPostDoc {
  @ApiProperty({ example: ID, description: 'Opens at Feed › Posts or Reels.' }) id!: string;
  @ApiProperty({ example: 'POST-3121' }) number!: string;
  @ApiProperty({ enum: CONTENT_KINDS }) kind!: string;
  @ApiProperty({ example: 'My cardiac physiology notes, part 1.' }) text!: string;
  @ApiProperty({ enum: CONTENT_STATUSES }) status!: string;
}

export class FeedCollectionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'COLLECTION-42' }) number!: string;
  @ApiProperty({ example: 'Cardiology revision' }) title!: string;
  @ApiProperty({ type: FeedPersonDoc, description: 'Whose profile it is on.' })
  owner!: FeedPersonDoc;
  @ApiProperty({
    enum: COLLECTION_STATUSES,
    description:
      'reported: live with reports waiting. removed: nobody sees it, not even its owner.',
  })
  status!: string;
  @ApiProperty({ example: 6, description: 'Posts and reels in it that aren’t removed.' })
  postCount!: number;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: AT }) updatedAt!: string;
  @ApiProperty({ example: 2, description: 'Every report, handled or not.' }) reports!: number;
  @ApiProperty({ type: FeedReportDoc, nullable: true }) report!: FeedReportDoc | null;
  @ApiProperty({ example: false, description: 'Reported and past dueAt.' }) isOverdue!: boolean;
  @ApiProperty({
    type: FeedModerationDoc,
    nullable: true,
    description: 'Who removed it, when and why; only while it is removed.',
  })
  moderation!: FeedModerationDoc | null;
  @ApiProperty({
    type: [FeedCollectionPostDoc],
    description: 'In the owner’s order. Empty in lists; filled on the item.',
  })
  posts!: FeedCollectionPostDoc[];
  @ApiProperty({
    type: [FeedHistoryDoc],
    description: 'Oldest first. Empty in lists; filled on the item.',
  })
  history!: FeedHistoryDoc[];
}

export class FeedStoryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'STORY-12' }) number!: string;
  @ApiProperty({ enum: ['photo', 'video'] }) kind!: string;
  @ApiProperty({ example: 'Day 12 of revision', description: 'Empty when there are none.' })
  text!: string;
  @ApiProperty({ type: FeedPersonDoc, description: 'Who shared it.' }) owner!: FeedPersonDoc;
  @ApiProperty({
    enum: STORY_STATUSES,
    description:
      'reported: live with reports waiting. removed: nobody sees it, not even its owner. expired: it ran out (24 hours), so nobody sees it.',
  })
  status!: string;
  @ApiProperty({ type: String, nullable: true, example: LINK, description: 'Signed, short-lived.' })
  url!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Videos: the cover still.' })
  posterUrl!: string | null;
  @ApiProperty({ type: Number, nullable: true, example: null }) durationSeconds!: number | null;
  @ApiProperty({ example: 4, description: 'Study partners who opened it.' }) viewCount!: number;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: AT, description: '24 hours after it was shared.' }) expiresAt!: string;
  @ApiProperty({ example: 2, description: 'Every report, handled or not.' }) reports!: number;
  @ApiProperty({ type: FeedReportDoc, nullable: true }) report!: FeedReportDoc | null;
  @ApiProperty({ example: false, description: 'Reported and past dueAt.' }) isOverdue!: boolean;
  @ApiProperty({
    type: FeedModerationDoc,
    nullable: true,
    description: 'Who removed it, when and why; only while it is removed.',
  })
  moderation!: FeedModerationDoc | null;
  @ApiProperty({
    type: [FeedHistoryDoc],
    description: 'Oldest first. Empty in lists; filled on the item.',
  })
  history!: FeedHistoryDoc[];
}

export class FeedAccessDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: FeedPersonDoc }) person!: FeedPersonDoc;
  @ApiProperty({ enum: ACCESS_STATUSES }) status!: string;
  @ApiProperty({ example: 'Repeated posts selling exam answers.' }) reason!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) by!: string;
  @ApiProperty({ example: AT }) startedAt!: string;
  @ApiProperty({ example: AT, description: 'When posting comes back, or came back.' })
  until!: string;
}

class ActivityLinkDoc {
  @ApiProperty({ enum: LINK_AREAS }) area!: string;
  @ApiProperty({ example: ID }) id!: string;
}

export class FeedActivityDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ example: 'Daniel Ubani', description: '"StudiPod" when nobody did it.' })
  admin!: string;
  @ApiProperty({ enum: AREAS }) area!: string;
  @ApiProperty({ example: 'Removed post' }) action!: string;
  @ApiProperty({ example: 'POST-3121' }) target!: string;
  @ApiProperty({ example: 'Sarah Kelly' }) person!: string;
  @ApiProperty({ example: 'Final FRCA' }) personExam!: string;
  @ApiProperty({ example: 'Shares answers to a live exam.' }) reason!: string;
  @ApiProperty({ type: String, nullable: true, example: '7 days' }) detail!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'by email and in the app' })
  told!: string | null;
  @ApiProperty({ example: true }) confirmedWithCode!: boolean;
  @ApiProperty({ type: ActivityLinkDoc, nullable: true }) link!: ActivityLinkDoc | null;
}

// ─── Pages ───────────────────────────────────────────────────────────────────────────────

class ContentCountsDoc {
  @ApiProperty({ example: 31 }) all!: number;
  @ApiProperty({ example: 7, description: 'With any reports.' }) reported!: number;
  @ApiProperty({ example: 1 }) hidden!: number;
  @ApiProperty({ example: 3 }) removed!: number;
}
class ContentStatsDoc {
  @ApiProperty({ example: 12 }) thisWeek!: number;
  @ApiProperty({ example: 7 }) reported!: number;
  @ApiProperty({ example: 1 }) overdue!: number;
}
export class FeedContentPageDoc {
  @ApiProperty({ type: [FeedContentDoc] }) items!: FeedContentDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ example: 31, description: 'In the tab, with the search and filters.' })
  total!: number;
  @ApiProperty({ type: ContentCountsDoc, description: 'Each tab, with the search and filters.' })
  counts!: ContentCountsDoc;
  @ApiProperty({ example: 31, description: 'Every post (or reel), before tab and filters.' })
  totalInArea!: number;
  @ApiProperty({ type: ContentStatsDoc, description: 'Of every post (or reel).' })
  stats!: ContentStatsDoc;
}

class CommentCountsDoc {
  @ApiProperty({ example: 40 }) all!: number;
  @ApiProperty({ example: 5 }) reported!: number;
  @ApiProperty({ example: 2 }) removed!: number;
}
class CommentStatsDoc {
  @ApiProperty({ example: 18 }) thisWeek!: number;
  @ApiProperty({ example: 5 }) reported!: number;
  @ApiProperty({ example: 2 }) removed!: number;
  @ApiProperty({ example: 0 }) overdue!: number;
}
export class FeedCommentPageDoc {
  @ApiProperty({ type: [FeedCommentDoc] }) items!: FeedCommentDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ example: 40 }) total!: number;
  @ApiProperty({ type: CommentCountsDoc }) counts!: CommentCountsDoc;
  @ApiProperty({ example: 40 }) totalInArea!: number;
  @ApiProperty({ type: CommentStatsDoc }) stats!: CommentStatsDoc;
}

class PhotoCountsDoc {
  @ApiProperty({ example: 22 }) all!: number;
  @ApiProperty({ example: 3 }) reported!: number;
  @ApiProperty({ example: 6, description: 'Not removed and no description.' })
  noDescription!: number;
  @ApiProperty({ example: 1 }) removed!: number;
}
class PhotoStatsDoc {
  @ApiProperty({ example: 9 }) thisWeek!: number;
  @ApiProperty({ example: 3 }) reported!: number;
  @ApiProperty({ example: 6 }) noDescription!: number;
  @ApiProperty({ example: 0 }) overdue!: number;
}
export class FeedPhotoPageDoc {
  @ApiProperty({ type: [FeedPhotoDoc] }) items!: FeedPhotoDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ example: 22 }) total!: number;
  @ApiProperty({ type: PhotoCountsDoc }) counts!: PhotoCountsDoc;
  @ApiProperty({ example: 22 }) totalInArea!: number;
  @ApiProperty({ type: PhotoStatsDoc }) stats!: PhotoStatsDoc;
}

class CollectionCountsDoc {
  @ApiProperty({ example: 14 }) all!: number;
  @ApiProperty({ example: 3, description: 'With any reports.' }) reported!: number;
  @ApiProperty({ example: 1 }) removed!: number;
}
class CollectionStatsDoc {
  @ApiProperty({ example: 5 }) thisWeek!: number;
  @ApiProperty({ example: 3 }) reported!: number;
  @ApiProperty({ example: 1 }) removed!: number;
  @ApiProperty({ example: 0 }) overdue!: number;
}
export class FeedCollectionPageDoc {
  @ApiProperty({ type: [FeedCollectionDoc] }) items!: FeedCollectionDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ example: 14, description: 'In the tab, with the search.' }) total!: number;
  @ApiProperty({ type: CollectionCountsDoc, description: 'Each tab, with the search.' })
  counts!: CollectionCountsDoc;
  @ApiProperty({ example: 14, description: 'Every collection, before tab and search.' })
  totalInArea!: number;
  @ApiProperty({ type: CollectionStatsDoc, description: 'Of every collection.' })
  stats!: CollectionStatsDoc;
}

class StoryCountsDoc {
  @ApiProperty({ example: 14 }) all!: number;
  @ApiProperty({ example: 3, description: 'With any reports.' }) reported!: number;
  @ApiProperty({ example: 1 }) removed!: number;
}
class StoryStatsDoc {
  @ApiProperty({ example: 5, description: 'Shared in the last 24 hours.' }) today!: number;
  @ApiProperty({ example: 3 }) reported!: number;
  @ApiProperty({ example: 1 }) removed!: number;
  @ApiProperty({ example: 0 }) overdue!: number;
}
export class FeedStoryPageDoc {
  @ApiProperty({ type: [FeedStoryDoc] }) items!: FeedStoryDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ example: 14, description: 'In the tab, with the search.' }) total!: number;
  @ApiProperty({ type: StoryCountsDoc, description: 'Each tab, with the search.' })
  counts!: StoryCountsDoc;
  @ApiProperty({ example: 14, description: 'Every story admin Feed holds, before tab and search.' })
  totalInArea!: number;
  @ApiProperty({ type: StoryStatsDoc, description: 'Of every story.' })
  stats!: StoryStatsDoc;
}

class AccessCountsDoc {
  @ApiProperty({ example: 4 }) paused!: number;
  @ApiProperty({ example: 6, description: 'Ran to their end or were ended early.' })
  ended!: number;
}
class AccessStatsDoc {
  @ApiProperty({ example: 4 }) paused!: number;
  @ApiProperty({ example: 1 }) endsThisWeek!: number;
}
export class FeedAccessPageDoc {
  @ApiProperty({ type: [FeedAccessDoc] }) items!: FeedAccessDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ example: 4 }) total!: number;
  @ApiProperty({ type: AccessCountsDoc }) counts!: AccessCountsDoc;
  @ApiProperty({ example: 10 }) totalInArea!: number;
  @ApiProperty({ type: AccessStatsDoc }) stats!: AccessStatsDoc;
}

class ActivityCountsDoc {
  @ApiProperty({ example: 25 }) all!: number;
  @ApiProperty({ example: 9 }) posts!: number;
  @ApiProperty({ example: 3 }) reels!: number;
  @ApiProperty({ example: 6 }) comments!: number;
  @ApiProperty({ example: 4 }) photos!: number;
  @ApiProperty({ example: 2 }) collections!: number;
  @ApiProperty({ example: 1 }) stories!: number;
  @ApiProperty({ example: 3 }) access!: number;
}
class ActivityStatsDoc {
  @ApiProperty({ example: 25 }) thisWeek!: number;
}
export class FeedActivityPageDoc {
  @ApiProperty({ type: [FeedActivityDoc] }) items!: FeedActivityDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ example: 25 }) total!: number;
  @ApiProperty({ type: ActivityCountsDoc }) counts!: ActivityCountsDoc;
  @ApiProperty({ example: 120, description: 'Everything in the last 12 months.' })
  totalInArea!: number;
  @ApiProperty({ type: ActivityStatsDoc }) stats!: ActivityStatsDoc;
}

// ─── Other ───────────────────────────────────────────────────────────────────────────────

export class FeedSummaryDoc {
  @ApiProperty({
    example: 5,
    description:
      'Live posts, reels, comments, photos, collections and stories with reports waiting: the sidebar count.',
  })
  waiting!: number;
}

class FeedOptionDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}
class FeedAdminOptionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) fullName!: string;
}
export class FeedFiltersDoc {
  @ApiProperty({ type: [FeedOptionDoc], description: 'Exams posts were shared with.' })
  exams!: FeedOptionDoc[];
  @ApiProperty({ type: [FeedOptionDoc], description: 'Main exams of paused candidates.' })
  pauseExams!: FeedOptionDoc[];
  @ApiProperty({ type: [FeedAdminOptionDoc], description: 'Administrators in Activity.' })
  admins!: FeedAdminOptionDoc[];
}

export class FeedChallengeDoc {
  @ApiProperty({ example: ID }) challengeId!: string;
  @ApiProperty({ example: 'd••••@studipod.com' }) maskedEmail!: string;
  @ApiProperty({ example: AT }) codeExpiresAt!: string;
  @ApiProperty({ example: AT }) resendAvailableAt!: string;
}

export class FeedChallengeWrapDoc {
  @ApiProperty({ type: FeedChallengeDoc }) challenge!: FeedChallengeDoc;
}

export class FeedChangeDoc {
  @ApiProperty({ enum: AREAS, description: 'Where the changed item lives.' }) area!: string;
  @ApiProperty({ example: ID, description: 'The item, or the pause for posting access.' })
  id!: string;
}
