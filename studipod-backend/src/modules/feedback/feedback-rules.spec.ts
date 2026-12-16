import { FEEDBACK_TAGS } from './feedback.constants';
import {
  canEditFeedback,
  cleanComment,
  feedbackClosesAt,
  feedbackStatus,
  feedbackSummary,
  orderedTags,
  othersWhoTookPart,
  tookPart,
  type FeedbackSeat,
  type FeedbackSession,
} from './feedback-rules';

const END = new Date('2026-12-16T20:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(END.getTime() + ms);

const seat = (userId: string, over: Partial<FeedbackSeat> = {}): FeedbackSeat => ({
  userId,
  response: 'ACCEPTED',
  leftAt: null,
  noShowAt: null,
  noShowReversedAt: null,
  ...over,
});

const session = (over: Partial<FeedbackSession> = {}): FeedbackSession => ({
  status: 'COMPLETED',
  endsAt: END,
  participants: [seat('me'), seat('sarah')],
  ...over,
});

describe('tookPart', () => {
  it('needs an accepted seat that was kept', () => {
    expect(tookPart(seat('a'))).toBe(true);
    expect(tookPart(seat('a', { response: 'PENDING' }))).toBe(false);
    expect(tookPart(seat('a', { response: 'DECLINED' }))).toBe(false);
    expect(tookPart(seat('a', { leftAt: END }))).toBe(false);
  });

  it('excludes an upheld no-show but not a reversed one', () => {
    expect(tookPart(seat('a', { noShowAt: END }))).toBe(false);
    expect(tookPart(seat('a', { noShowAt: END, noShowReversedAt: at(HOUR) }))).toBe(true);
  });
});

describe('feedbackStatus', () => {
  it('is open after the end, within 7 days', () => {
    expect(feedbackStatus(session(), 'me', null, at(15 * 60_000))).toBe('open');
    expect(feedbackStatus(session(), 'me', null, at(7 * DAY))).toBe('open');
  });

  it('is closed once the 7 days have passed', () => {
    expect(feedbackStatus(session(), 'me', null, at(7 * DAY + 1))).toBe('closed');
  });

  it('is given once feedback exists, whatever the window', () => {
    const given = { rating: 4, createdAt: at(HOUR) };
    expect(feedbackStatus(session(), 'me', given, at(30 * DAY))).toBe('given');
  });

  it('treats a confirmed session past its end as finished', () => {
    expect(feedbackStatus(session({ status: 'CONFIRMED' }), 'me', null, at(1))).toBe('open');
    expect(feedbackStatus(session({ status: 'CONFIRMED' }), 'me', null, at(-1))).toBe(
      'unavailable',
    );
  });

  it('is unavailable for sessions that did not happen', () => {
    for (const status of ['CANCELLED', 'DECLINED', 'EXPIRED', 'NO_SHOW', 'PROPOSED']) {
      expect(feedbackStatus(session({ status }), 'me', null, at(HOUR))).toBe('unavailable');
    }
  });

  it('is unavailable to people who did not take part, or when nobody else did', () => {
    const missed = session({ participants: [seat('me', { noShowAt: END }), seat('sarah')] });
    expect(feedbackStatus(missed, 'me', null, at(HOUR))).toBe('unavailable');
    const alone = session({ participants: [seat('me'), seat('sarah', { leftAt: END })] });
    expect(feedbackStatus(alone, 'me', null, at(HOUR))).toBe('unavailable');
    expect(feedbackStatus(session(), 'stranger', null, at(HOUR))).toBe('unavailable');
  });
});

describe('othersWhoTookPart', () => {
  it('leaves out the viewer and anyone who did not take part', () => {
    const group = session({
      participants: [seat('me'), seat('sarah'), seat('tom', { response: 'DECLINED' }), seat('ben')],
    });
    expect(othersWhoTookPart(group, 'me').map((s) => s.userId)).toEqual(['sarah', 'ben']);
  });
});

describe('canEditFeedback', () => {
  it('allows changes for 24 hours after it was first given', () => {
    const given = { rating: 3, createdAt: at(HOUR) };
    expect(canEditFeedback(given, at(HOUR + 24 * HOUR))).toBe(true);
    expect(canEditFeedback(given, at(HOUR + 24 * HOUR + 1))).toBe(false);
    expect(canEditFeedback(null, at(HOUR))).toBe(false);
  });
});

describe('feedbackSummary', () => {
  it('gives the status, closing time and rating for Sessions history', () => {
    expect(feedbackSummary(session(), 'me', null, at(HOUR))).toEqual({
      status: 'open',
      closesAt: feedbackClosesAt(END).toISOString(),
      rating: null,
    });
    expect(feedbackSummary(session(), 'me', { rating: 5, createdAt: at(HOUR) }, at(HOUR))).toEqual(
      expect.objectContaining({ status: 'given', rating: 5 }),
    );
  });

  it('is null when feedback does not apply', () => {
    expect(feedbackSummary(session({ status: 'CANCELLED' }), 'me', null, at(HOUR))).toBeNull();
  });
});

describe('orderedTags and cleanComment', () => {
  it('keeps each tag once in the fixed order', () => {
    expect(orderedTags(['focused', 'wellPrepared', 'focused'], FEEDBACK_TAGS)).toEqual([
      'wellPrepared',
      'focused',
    ]);
  });

  it('trims comments and turns empty ones into null', () => {
    expect(cleanComment('  Great run through.\r\nThanks  ')).toBe('Great run through.\nThanks');
    expect(cleanComment('   ')).toBeNull();
    expect(cleanComment(null)).toBeNull();
    expect(cleanComment(undefined)).toBeNull();
  });
});
