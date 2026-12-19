import { ApiProperty } from '@nestjs/swagger';
import { FeedPersonDoc } from './feed.responses';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-18T09:30:00.000Z';
const LATER = '2026-12-19T09:30:00.000Z';
const LINK = 'https://files.studipod.com/feed/…?X-Amz-Signature=…';

export class FeedStoryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: ID }) ownerId!: string;
  @ApiProperty({ enum: ['photo', 'video'], example: 'photo' }) kind!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: LINK,
    description: 'Signed, short-lived. Null when files can’t be shown.',
  })
  url!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Videos: the cover still.' })
  posterUrl!: string | null;
  @ApiProperty({ type: Number, nullable: true, example: 1080 }) width!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: 1920 }) height!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: null, description: 'Videos: seconds.' })
  durationSeconds!: number | null;
  @ApiProperty({ example: 'Day 12 of revision', description: 'Empty when there are none.' })
  text!: string;
  @ApiProperty({ example: AT }) postedAt!: string;
  @ApiProperty({ example: LATER, description: '24 hours after it was shared.' })
  expiresAt!: string;
  @ApiProperty({ example: false, description: 'The viewer opened it (true on their own).' })
  isSeen!: boolean;
  @ApiProperty({ example: false }) isMine!: boolean;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: null,
    description: 'Their own stories only: how many partners opened it.',
  })
  viewerCount!: number | null;
}

export class StoryTrayEntryDoc {
  @ApiProperty({ type: FeedPersonDoc }) person!: FeedPersonDoc;
  @ApiProperty({ example: 2 }) storyCount!: number;
  @ApiProperty({ example: true, description: 'A story the viewer hasn’t opened.' })
  hasUnseen!: boolean;
  @ApiProperty({ type: String, nullable: true, example: AT, description: 'The newest story.' })
  latestAt!: string | null;
}

export class StoryTrayDoc {
  @ApiProperty({ type: StoryTrayEntryDoc, description: '“Your story”, even with no stories.' })
  mine!: StoryTrayEntryDoc;
  @ApiProperty({
    type: [StoryTrayEntryDoc],
    description: 'Partners with stories: unseen first, then newest first.',
  })
  people!: StoryTrayEntryDoc[];
}

export class PersonStoriesDoc {
  @ApiProperty({ type: FeedPersonDoc }) person!: FeedPersonDoc;
  @ApiProperty({ type: [FeedStoryDoc], description: 'Oldest first, the order they play in.' })
  stories!: FeedStoryDoc[];
}

export class StoryViewerDoc {
  @ApiProperty({ type: FeedPersonDoc }) person!: FeedPersonDoc;
  @ApiProperty({ example: AT }) viewedAt!: string;
}

export class StoryViewersDoc {
  @ApiProperty({ type: [StoryViewerDoc] }) items!: StoryViewerDoc[];
  @ApiProperty({ example: 4 }) total!: number;
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
