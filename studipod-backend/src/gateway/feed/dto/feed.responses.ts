import { ApiProperty } from '@nestjs/swagger';
import { FEED_ASPECTS, FEED_AUDIENCES } from '../../../modules/feed/feed.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-18T09:30:00.000Z';
const LINK = 'https://files.studipod.com/feed/…?X-Amz-Signature=…';

export class FeedPersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Chidi Okafor' }) fullName!: string;
  @ApiProperty({ example: 'CO' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
  @ApiProperty({ example: 'Medical doctor', description: 'Empty when they hide it.' })
  profession!: string;
  @ApiProperty({ example: 'Final FRCA', description: 'Their main exam; empty without one.' })
  exam!: string;
  @ApiProperty({ enum: ['you', 'partner', 'requested', 'none'], example: 'partner' })
  relationship!: string;
}

export class FeedMediaDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: ['photo', 'video'] }) kind!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: LINK,
    description: 'Signed, short-lived. Null when files can’t be shown.',
  })
  url!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Videos: the cover still.' })
  posterUrl!: string | null;
  @ApiProperty({ example: 'Handwritten notes on the oxygen cascade.' }) alt!: string;
  @ApiProperty({ type: Number, nullable: true, example: 1080 }) width!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: 1350 }) height!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: null }) durationSeconds!: number | null;
}

export class FeedVideoDoc {
  @ApiProperty({ type: String, nullable: true, example: LINK }) url!: string | null;
  @ApiProperty({ type: String, nullable: true }) posterUrl!: string | null;
  @ApiProperty({ example: 'video/mp4' }) contentType!: string;
  @ApiProperty({ example: 0, description: 'Play from here (ms).' }) startMs!: number;
  @ApiProperty({ example: 42000, description: 'Stop here (ms).' }) endMs!: number;
  @ApiProperty({ example: 42 }) durationSeconds!: number;
}

export class FeedCommentDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: FeedPersonDoc }) author!: FeedPersonDoc;
  @ApiProperty({ example: 'This is brilliant.' }) text!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: 2 }) likeCount!: number;
  @ApiProperty({ example: false }) isLiked!: boolean;
  @ApiProperty({ example: false }) isMine!: boolean;
  @ApiProperty({ example: false, description: 'Their comment, or a comment on their post.' })
  canDelete!: boolean;
  @ApiProperty({ type: () => [FeedCommentDoc], description: 'Replies, oldest first.' })
  replies!: FeedCommentDoc[];
}

class FeedExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}

class FeedModerationDoc {
  @ApiProperty({ example: 'Shows a patient’s name.' }) reason!: string;
  @ApiProperty({ example: AT }) at!: string;
}

export class FeedPostDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: ['post', 'reel'] }) kind!: string;
  @ApiProperty({ type: FeedPersonDoc }) author!: FeedPersonDoc;
  @ApiProperty({ example: 'My one-page summary of ultrasound physics.' }) caption!: string;
  @ApiProperty({ type: [FeedMediaDoc] }) media!: FeedMediaDoc[];
  @ApiProperty({ type: FeedVideoDoc, nullable: true, description: 'Reels only.' })
  video!: FeedVideoDoc | null;
  @ApiProperty({ enum: FEED_ASPECTS }) aspect!: string;
  @ApiProperty({ enum: FEED_AUDIENCES }) audience!: string;
  @ApiProperty({ type: [FeedExamDoc] }) exams!: FeedExamDoc[];
  @ApiProperty({ example: AT, description: 'When it went live: when it was shared.' })
  postedAt!: string;
  @ApiProperty({ example: 24 }) likeCount!: number;
  @ApiProperty({ example: false }) isLiked!: boolean;
  @ApiProperty({
    type: FeedPersonDoc,
    nullable: true,
    description: 'Someone who liked it, a study partner first.',
  })
  likedBy!: FeedPersonDoc | null;
  @ApiProperty({ example: 8 }) commentCount!: number;
  @ApiProperty({ example: 3 }) shareCount!: number;
  @ApiProperty({ example: false }) isSaved!: boolean;
  @ApiProperty({ example: false }) isEdited!: boolean;
  @ApiProperty({ example: false }) commentsOff!: boolean;
  @ApiProperty({ example: true, description: 'Reels: the candidate watched it.' })
  isSeen!: boolean;
  @ApiProperty({
    enum: ['live', 'hidden', 'removed'],
    description: 'Anything but `live` only on the candidate’s own posts.',
  })
  status!: string;
  @ApiProperty({ type: FeedModerationDoc, nullable: true }) moderation!: FeedModerationDoc | null;
  @ApiProperty({ type: [FeedCommentDoc], description: 'The first comments, for the card.' })
  previewComments!: FeedCommentDoc[];
}

export class FeedPageDoc {
  @ApiProperty({ type: [FeedPostDoc] }) items!: FeedPostDoc[];
  @ApiProperty({ type: String, nullable: true, description: 'Null on the last page.' })
  nextCursor!: string | null;
}

export class NewCountDoc {
  @ApiProperty({ example: 3 }) count!: number;
}

class PartnerReelGroupDoc {
  @ApiProperty({ type: FeedPersonDoc }) person!: FeedPersonDoc;
  @ApiProperty({ type: [FeedPostDoc], description: 'Oldest first.' }) reels!: FeedPostDoc[];
  @ApiProperty({ example: true }) hasUnseen!: boolean;
}

export class PartnerReelsDoc {
  @ApiProperty({ type: [FeedPostDoc], description: 'The candidate’s own reels, newest first.' })
  mine!: FeedPostDoc[];
  @ApiProperty({ type: [PartnerReelGroupDoc] }) groups!: PartnerReelGroupDoc[];
}

export class FeedUploadDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: ['photo', 'video'] }) kind!: string;
  @ApiProperty({ type: String, nullable: true, example: LINK }) url!: string | null;
  @ApiProperty({ type: String, nullable: true }) posterUrl!: string | null;
  @ApiProperty({ type: Number, nullable: true, example: 1080 }) width!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: 1350 }) height!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: 42 }) durationSeconds!: number | null;
  @ApiProperty({ example: 2_400_000 }) sizeBytes!: number;
}

export class FeedDirectUploadDoc {
  @ApiProperty({
    example: ID,
    description: 'Finish it with POST /v1/feed/uploads/direct/{id}/complete.',
  })
  id!: string;
  @ApiProperty({
    example: 'https://<account>.r2.cloudflarestorage.com/<bucket>/feed/…?X-Amz-Signature=…',
    description:
      'Send the video here with `PUT`, the file as the body and a `Content-Type` header equal to `contentType`. The type and exact size are signed into the link; anything else is refused by storage. Holds no credentials.',
  })
  uploadUrl!: string;
  @ApiProperty({ example: 'video/mp4' }) contentType!: string;
  @ApiProperty({ example: AT, description: 'The PUT must start before this.' })
  expiresAt!: string;
}

export class PostingStatusDoc {
  @ApiProperty({ example: true }) canPost!: boolean;
  @ApiProperty({ enum: ['emailNotVerified', 'paused'], nullable: true, example: null })
  reason!: string | null;
  @ApiProperty({ type: String, nullable: true, example: null }) pausedUntil!: string | null;
  @ApiProperty({ type: [FeedExamDoc] }) exams!: FeedExamDoc[];
}

export class LikeStateDoc {
  @ApiProperty({ example: true }) isLiked!: boolean;
  @ApiProperty({ example: 25 }) likeCount!: number;
}

export class SaveStateDoc {
  @ApiProperty({ example: true }) isSaved!: boolean;
}

export class ShareCountDoc {
  @ApiProperty({ example: 4 }) shareCount!: number;
}

export class LikersPageDoc {
  @ApiProperty({ type: [FeedPersonDoc] }) items!: FeedPersonDoc[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
  @ApiProperty({ example: 24 }) total!: number;
}

export class CommentPageDoc {
  @ApiProperty({ type: [FeedCommentDoc] }) items!: FeedCommentDoc[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
  @ApiProperty({ example: 8, description: 'Comments and replies on the post.' }) total!: number;
}

class MutedPersonDoc extends FeedPersonDoc {
  @ApiProperty({ example: AT }) mutedAt!: string;
}

export class MutesDoc {
  @ApiProperty({ type: [MutedPersonDoc] }) items!: MutedPersonDoc[];
}

export class FeedProfileDoc {
  @ApiProperty({ type: FeedPersonDoc }) person!: FeedPersonDoc;
  @ApiProperty({ example: 10 }) postCount!: number;
  @ApiProperty({ example: 6 }) followerCount!: number;
  @ApiProperty({ example: 6 }) followingCount!: number;
  @ApiProperty({ example: true }) hasUnseenReel!: boolean;
  @ApiProperty({
    example: 2,
    description: 'Their stories the candidate may see now (partners and yourself only).',
  })
  storyCount!: number;
  @ApiProperty({ example: true, description: 'A story the candidate hasn’t opened: the ring.' })
  hasUnseenStory!: boolean;
  @ApiProperty({ example: false }) isMuted!: boolean;
  @ApiProperty({ example: false }) isUnfollowed!: boolean;
  @ApiProperty({ type: [FeedPersonDoc] }) followedBy!: FeedPersonDoc[];
  @ApiProperty({ example: 2 }) followedByCount!: number;
  @ApiProperty({ example: AT, description: 'When they joined StudiPod.' }) joinedAt!: string;
}

export class ConnectionsPageDoc {
  @ApiProperty({ type: [FeedPersonDoc] }) items!: FeedPersonDoc[];
  @ApiProperty({ example: 6 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
}
