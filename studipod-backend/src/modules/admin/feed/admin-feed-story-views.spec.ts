import { storyStatus, storyView, type StoryRecord } from './admin-feed-story-views';
import { UNKNOWN_PERSON } from './admin-feed-views';

const NOW = new Date('2026-12-19T12:00:00Z');
const HOUR = 3_600_000;

const record = (overrides: Partial<StoryRecord> = {}): StoryRecord => ({
  id: 'story-1',
  number: 12,
  ownerId: 'owner-1',
  kind: 'PHOTO',
  fileKey: 'feed/owner-1/a.jpg',
  contentType: 'image/jpeg',
  sizeBytes: 1000,
  width: 1080,
  height: 1920,
  posterKey: null,
  durationSeconds: null,
  text: 'Day 12 of revision',
  status: 'LIVE',
  expiresAt: new Date(NOW.getTime() + 10 * HOUR),
  moderatedById: null,
  moderatedAt: null,
  moderationReason: null,
  createdAt: new Date(NOW.getTime() - 14 * HOUR),
  updatedAt: NOW,
  moderatedBy: null,
  reports: [],
  _count: { views: 3 },
  ...overrides,
});
const openReport = {
  reason: 'Spam or advertising',
  note: null,
  createdAt: new Date(NOW.getTime() - 5 * HOUR),
  resolvedAt: null,
};

describe('storyStatus', () => {
  it('is live, reported, expired or removed', () => {
    expect(storyStatus(record(), NOW)).toBe('live');
    expect(storyStatus(record({ reports: [openReport] }), NOW)).toBe('reported');
    expect(
      storyStatus(record({ reports: [openReport], expiresAt: new Date(NOW.getTime() - 1) }), NOW),
    ).toBe('expired');
    expect(storyStatus(record({ status: 'REMOVED', expiresAt: new Date(0) }), NOW)).toBe('removed');
  });
});

describe('storyView', () => {
  it('numbers the story and marks overdue reports, never naming who reported', () => {
    const view = storyView(
      record({ reports: [openReport] }),
      UNKNOWN_PERSON,
      { url: 'https://files.example/a', posterUrl: null },
      NOW,
    );
    expect(view).toMatchObject({
      number: 'STORY-12',
      kind: 'photo',
      text: 'Day 12 of revision',
      status: 'reported',
      viewCount: 3,
      reports: 1,
      isOverdue: true,
      url: 'https://files.example/a',
      moderation: null,
    });
    expect(JSON.stringify(view)).not.toContain('reporter');
  });
});
