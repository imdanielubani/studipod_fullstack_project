import { describe, expect, it } from 'vitest';

import {
  contentKindLine,
  isOverdue,
  matches,
  onLine,
  reportersPhrase,
  showingLabel,
} from '../lib/format';
import { atDay, formatFeedWhen, formatFeedWhenInSentence } from '../lib/time';
import type { FeedState } from './contract';
import { waitingCount } from './mock-feed-api';
import { createSampleFeed } from './sample-data';
import { applyChange } from './store';

const BASE = new Date(2026, 11, 17, 16, 0);
const NOW = new Date(2026, 11, 17, 16, 30);
const ACTOR = 'Daniel Ubani';

function sample(): FeedState {
  return createSampleFeed(BASE);
}

const content = (state: FeedState, number: string) =>
  state.content.find((item) => item.number === number)!;

describe('sample feed', () => {
  it('has posts, reels, comments, photos and pauses in every state the screens show', () => {
    const state = sample();
    const posts = state.content.filter((item) => item.kind === 'post');
    expect(posts.filter((item) => item.status === 'held')).toHaveLength(4);
    expect(posts.filter((item) => item.reports > 0)).toHaveLength(7);
    expect(state.comments.filter((item) => item.status === 'reported')).toHaveLength(6);
    expect(state.photos.filter((item) => item.status === 'removed')).toHaveLength(5);
    expect(state.access.filter((item) => item.status === 'paused')).toHaveLength(3);
  });

  it('logs every seeded hide, removal and pause, newest first', () => {
    const state = sample();
    const kevin = state.activity.find((entry) => entry.target === 'POST-3096')!;
    expect(kevin).toMatchObject({
      admin: 'Grace Adeyemi',
      action: 'Hid post',
      person: 'Kevin Shaw',
    });
    const times = state.activity.map((entry) => entry.at);
    expect([...times].sort().reverse()).toEqual(times);
    expect(state.activity.some((entry) => entry.action === 'Pause ended')).toBe(true);
  });

  it('counts reported and held items for the sidebar', () => {
    // 4 reported and 6 held posts and reels, 6 reported comments, 2 reported photos.
    expect(waitingCount(sample())).toBe(18);
  });
});

describe('applyChange', () => {
  it('hides a post with who and why, and logs it', () => {
    const next = applyChange(
      sample(),
      { kind: 'content', id: 'post-3121', action: 'hide', reason: 'Live exam questions' },
      ACTOR,
      NOW,
    );
    const post = content(next, 'POST-3121');
    expect(post.status).toBe('hidden');
    expect(post.moderation).toEqual({
      by: ACTOR,
      at: NOW.toISOString(),
      reason: 'Live exam questions',
    });
    expect(post.history.at(-1)?.title).toBe('Hidden by Daniel Ubani');
    expect(next.activity[0]).toMatchObject({
      action: 'Hid post',
      target: 'POST-3121',
      admin: ACTOR,
    });
  });

  it('never changes the state it was given', () => {
    const state = sample();
    const before = JSON.stringify(state);
    applyChange(
      state,
      { kind: 'content', id: 'post-3121', action: 'remove', reason: 'x' },
      ACTOR,
      NOW,
    );
    expect(JSON.stringify(state)).toBe(before);
  });

  it('approves a held post and the photos waiting with it', () => {
    const next = applyChange(
      sample(),
      { kind: 'content', id: 'post-3086', action: 'approve', reason: '' },
      ACTOR,
      NOW,
    );
    expect(content(next, 'POST-3086').status).toBe('live');
    expect(next.photos.find((photo) => photo.fileName === 'whiteboard.webp')?.status).toBe('live');
    expect(next.activity[0]).toMatchObject({
      action: 'Approved post',
      reason: 'First post, follows the rules',
    });
  });

  it('turns comments off and on without touching the status', () => {
    const off = applyChange(
      sample(),
      { kind: 'content', id: 'post-3119', action: 'commentsOff', reason: '' },
      ACTOR,
      NOW,
    );
    expect(content(off, 'POST-3119')).toMatchObject({ status: 'live', commentsOff: true });
    const on = applyChange(
      off,
      { kind: 'content', id: 'post-3119', action: 'commentsOn', reason: '' },
      ACTOR,
      NOW,
    );
    expect(content(on, 'POST-3119').commentsOff).toBe(false);
  });

  it('removes a post and pauses its author for 7 days when decided', () => {
    const next = applyChange(
      sample(),
      {
        kind: 'decide',
        area: 'posts',
        id: 'post-3121',
        decision: 'removeAndPause',
        tellAuthor: true,
        reason: 'Feed rule 4',
      },
      ACTOR,
      NOW,
    );
    const post = content(next, 'POST-3121');
    expect(post.status).toBe('removed');
    expect(post.decision).toMatchObject({
      label: 'Remove post and pause posting for 7 days',
      by: ACTOR,
    });
    const pause = next.access.find(
      (item) => item.person.fullName === 'Ifeoma Nwosu' && item.status === 'paused',
    )!;
    // Ifeoma was already paused: the same pause now ends 7 days from now.
    expect(next.access.filter((item) => item.person.fullName === 'Ifeoma Nwosu')).toHaveLength(1);
    expect(new Date(pause.until).getDate()).toBe(24);
    expect(next.activity.slice(0, 2).map((entry) => entry.action)).toEqual([
      'Paused posting',
      'Removed post',
    ]);
  });

  it('dismisses reports on a comment and keeps it up', () => {
    const next = applyChange(
      sample(),
      { kind: 'comment', id: 'comment-8841', action: 'dismiss', reason: 'Not a personal attack' },
      ACTOR,
      NOW,
    );
    const comment = next.comments.find((item) => item.id === 'comment-8841')!;
    expect(comment.status).toBe('live');
    expect(next.activity[0]).toMatchObject({ action: 'Dismissed reports', told: null });
  });

  it('asks for a photo description without changing the photo', () => {
    const next = applyChange(
      sample(),
      { kind: 'photo', id: 'photo-5539', action: 'askDescription', reason: '' },
      ACTOR,
      NOW,
    );
    const photo = next.photos.find((item) => item.id === 'photo-5539')!;
    expect(photo).toMatchObject({ status: 'live', descriptionAskedAt: NOW.toISOString() });
  });

  it('restores posting early and moves the end date of a pause', () => {
    const state = sample();
    const kevin = state.access.find((item) => item.person.fullName === 'Kevin Shaw')!;
    const moved = applyChange(
      state,
      {
        kind: 'changeEnd',
        accessId: kevin.id,
        until: atDay(12, '12:00', NOW),
        reason: 'Third report',
      },
      ACTOR,
      NOW,
    );
    expect(moved.activity[0]).toMatchObject({
      action: 'Changed pause end',
      detail: 'Until Tue 29 Dec 2026',
    });
    const restored = applyChange(
      moved,
      { kind: 'restoreAccess', accessId: kevin.id, reason: 'Appeal' },
      ACTOR,
      NOW,
    );
    expect(restored.access.find((item) => item.id === kevin.id)).toMatchObject({
      status: 'restoredEarly',
      until: NOW.toISOString(),
    });
  });

  it('refuses a change to an item that no longer exists', () => {
    expect(() =>
      applyChange(
        sample(),
        { kind: 'comment', id: 'missing', action: 'remove', reason: 'x' },
        ACTOR,
        NOW,
      ),
    ).toThrow('This item no longer exists.');
  });
});

describe('feed wording', () => {
  it('describes posts, reels and comments as the tables do', () => {
    const state = sample();
    expect(contentKindLine(content(state, 'POST-3119'))).toBe('Notes · 3 photos');
    expect(contentKindLine(content(state, 'POST-3121'))).toBe('Question · no photos');
    expect(contentKindLine(content(state, 'REEL-2207'))).toBe('Reel · 0:58');
    expect(onLine(state.comments.find((item) => item.id === 'comment-8841')!)).toBe(
      'On Priya Shah’s reel',
    );
  });

  it('links each sample photo to the post it is in', () => {
    const state = sample();
    const photo = state.photos.find((item) => item.fileName === 'IMG_2041.jpg')!;
    expect(state.content.find((item) => item.id === photo.postId)?.number).toBe('POST-3119');
  });

  it('says who reported it without naming anyone', () => {
    expect(reportersPhrase(1)).toBe('the person who reported it');
    expect(reportersPhrase(3)).toBe('the 3 people who reported it');
  });

  it('shows the range of a page, or the whole count on one page', () => {
    expect(showingLabel(1, 8, 31, 'posts')).toBe('Showing 1–8 of 31 posts');
    expect(showingLabel(1, 4, 4, 'hidden posts')).toBe('Showing 4 of 4 hidden posts');
  });

  it('matches searches on any text, ignoring case', () => {
    expect(matches('  ifeoma ', 'Ifeoma Nwosu')).toBe(true);
    expect(matches('mock oral answers', 'Ifeoma Nwosu', null)).toBe(false);
    expect(matches('', 'anything')).toBe(true);
  });

  it('marks reported items overdue four hours after the first report', () => {
    const post = content(sample(), 'POST-3121');
    expect(isOverdue(post, new Date(2026, 11, 17, 13, 39))).toBe(false);
    expect(isOverdue(post, new Date(2026, 11, 17, 13, 41))).toBe(true);
  });

  it('writes times in 12-hour form with the day', () => {
    const now = new Date();
    expect(formatFeedWhen(atDay(0, '09:12', now))).toBe('Today, 9:12 AM');
    expect(formatFeedWhen(atDay(-1, '19:05', now))).toBe('Yesterday, 7:05 PM');
    expect(formatFeedWhenInSentence(atDay(0, '09:12', now))).toBe('today at 9:12 AM');
  });
});
