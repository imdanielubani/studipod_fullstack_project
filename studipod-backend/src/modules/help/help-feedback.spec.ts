import { feedbackStats, keptComment } from './help-feedback.service';

describe('feedbackStats', () => {
  it('has no percent before anyone answers', () => {
    expect(feedbackStats(0, 0)).toEqual({
      helpful: 0,
      notHelpful: 0,
      total: 0,
      helpfulPercent: null,
    });
  });

  it('rounds the share of yes answers to a whole percent', () => {
    expect(feedbackStats(2, 1).helpfulPercent).toBe(67);
    expect(feedbackStats(1, 2).helpfulPercent).toBe(33);
    expect(feedbackStats(5, 0).helpfulPercent).toBe(100);
    expect(feedbackStats(0, 4)).toMatchObject({ total: 4, helpfulPercent: 0 });
  });
});

describe('keptComment', () => {
  it('drops the comment with a yes', () => {
    expect(keptComment({ helpful: true, comment: 'Great' })).toBeNull();
  });

  it('keeps a trimmed comment with a no, and blank means none', () => {
    expect(keptComment({ helpful: false, comment: '  Too short.  ' })).toBe('Too short.');
    expect(keptComment({ helpful: false, comment: '   ' })).toBeNull();
    expect(keptComment({ helpful: false, comment: null })).toBeNull();
    expect(keptComment({ helpful: false })).toBeNull();
  });
});
