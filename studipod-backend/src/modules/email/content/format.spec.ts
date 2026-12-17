import { formatSessionTime } from '../../notifications/notification-content.service';
import { formatClockAt, formatUtc } from './format';

describe('email and notification times', () => {
  it('writes clock times with AM and PM', () => {
    const evening = new Date('2026-12-17T19:05:00Z');
    expect(formatClockAt(evening)).toBe('7:05 PM');
    expect(formatClockAt(evening, 'Africa/Lagos')).toBe('8:05 PM');
    expect(formatClockAt(new Date('2026-12-17T00:30:00Z'))).toBe('12:30 AM');
    expect(formatClockAt(new Date('2026-12-17T12:00:00Z'))).toBe('12:00 PM');
    expect(formatClockAt(evening, 'Not/AZone')).toBe('7:05 PM');
  });

  it('dates security emails in UTC with AM and PM', () => {
    expect(formatUtc(new Date('2026-12-01T10:15:00Z'))).toBe('1 Dec 2026, 10:15 AM UTC');
    expect(formatUtc(new Date('2026-12-01T22:40:00Z'))).toBe('1 Dec 2026, 10:40 PM UTC');
  });

  it('gives session times in the reader’s time zone', () => {
    const at = new Date('2026-12-14T17:00:00Z');
    expect(formatSessionTime(at, 'Africa/Lagos')).toBe('Mon 14 Dec, 6:00 PM');
    expect(formatSessionTime(at, null)).toBe('Mon 14 Dec, 5:00 PM');
    expect(formatSessionTime(at, 'Not/AZone')).toBe('Mon 14 Dec, 5:00 PM');
  });
});
