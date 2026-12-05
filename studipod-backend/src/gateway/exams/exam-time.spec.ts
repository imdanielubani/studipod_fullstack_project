import { isNearby, utcOffsetMinutes } from './exam-time';

const WINTER = new Date('2027-01-15T12:00:00Z');
const SUMMER = new Date('2027-07-15T12:00:00Z');

describe('utcOffsetMinutes', () => {
  it('reads whole, negative and half-hour offsets', () => {
    expect(utcOffsetMinutes('Europe/London', WINTER)).toBe(0);
    expect(utcOffsetMinutes('Europe/London', SUMMER)).toBe(60);
    expect(utcOffsetMinutes('America/New_York', WINTER)).toBe(-300);
    expect(utcOffsetMinutes('Asia/Kolkata', WINTER)).toBe(330);
  });

  it('is null for an unknown zone', () => {
    expect(utcOffsetMinutes('Mars/Olympus', WINTER)).toBeNull();
  });
});

describe('isNearby', () => {
  it('counts zones within the window', () => {
    expect(isNearby('Europe/London', 'Africa/Lagos', WINTER, 60)).toBe(true);
    expect(isNearby('Europe/London', 'Asia/Dubai', WINTER, 60)).toBe(false);
    expect(isNearby('Europe/London', 'Mars/Olympus', WINTER, 60)).toBe(false);
  });
});
