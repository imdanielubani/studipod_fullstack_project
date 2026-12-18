import { ApiProperty } from '@nestjs/swagger';
import { FeedPostDoc } from './feed.responses';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-18T09:30:00.000Z';
const LINK = 'https://files.studipod.com/feed/…?X-Amz-Signature=…';

export class FeedCollectionCoverDoc {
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
}

export class FeedCollectionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: ID }) ownerId!: string;
  @ApiProperty({ example: 'Physics notes' }) title!: string;
  @ApiProperty({ example: true, description: 'The candidate’s own collection.' })
  isMine!: boolean;
  @ApiProperty({ example: 6, description: 'Posts and reels in it the candidate may see.' })
  postCount!: number;
  @ApiProperty({
    type: [String],
    example: [ID],
    description: 'Those posts’ ids, in the collection’s order.',
  })
  postIds!: string[];
  @ApiProperty({
    type: FeedCollectionCoverDoc,
    nullable: true,
    description: 'The first of those posts’ first photo or video; null without one.',
  })
  cover!: FeedCollectionCoverDoc | null;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: AT }) updatedAt!: string;
}

export class FeedCollectionListDoc {
  @ApiProperty({ type: [FeedCollectionDoc], description: 'Oldest first.' })
  items!: FeedCollectionDoc[];
}

export class FeedCollectionPageDoc {
  @ApiProperty({ type: FeedCollectionDoc }) collection!: FeedCollectionDoc;
  @ApiProperty({ type: [FeedPostDoc], description: 'In the collection’s order.' })
  items!: FeedPostDoc[];
  @ApiProperty({ type: String, nullable: true, description: 'Null on the last page.' })
  nextCursor!: string | null;
}
