import { describe, expect, it } from 'vitest';

import {
  examMonthEnd,
  isSameStudyDays,
  mainSlot,
  repeatUntil,
  splitStudyDays,
  studyDaysToSave,
  weekDates,
  weekStartOf,
  weeklyCopies,
  weeklyPatterns,
} from '@/features/availability/lib/study-days';
import type { ExamDay } from '@/features/onboarding/api';

const day = (date: string, slot: ExamDay['slot'] = 'evening'): ExamDay => ({
  date,
  slot,
  start: slot === 'morning' ? '09:00' : slot === 'afternoon' ? '13:00' : '18:00',
  end: slot === 'morning' ? '12:00' : slot === 'afternoon' ? '17:00' : '21:00',
});

describe('study days', () => {
  it('splits saved days into earlier ones and today onwards, sorted', () => {
    const { past, upcoming } = splitStudyDays(
      [day('2026-12-20'), day('2026-12-14'), day('2026-12-01')],
      '2026-12-14',
    );
    expect(past.map((item) => item.date)).toEqual(['2026-12-01']);
    expect(upcoming.map((item) => item.date)).toEqual(['2026-12-14', '2026-12-20']);
  });

  it('saves earlier days untouched alongside the edited ones', () => {
    expect(studyDaysToSave([day('2026-12-01')], [day('2026-12-20'), day('2026-12-15')])).toEqual([
      day('2026-12-01'),
      day('2026-12-15'),
      day('2026-12-20'),
    ]);
  });

  it('compares days and times, not order', () => {
    expect(
      isSameStudyDays(
        [day('2026-12-15'), day('2026-12-16')],
        [day('2026-12-16'), day('2026-12-15')],
      ),
    ).toBe(true);
    expect(isSameStudyDays([day('2026-12-15')], [day('2026-12-15', 'morning')])).toBe(false);
    expect(isSameStudyDays([day('2026-12-15')], [])).toBe(false);
  });

  it('names the part of the day most days use, only when one leads', () => {
    expect(mainSlot([day('2026-12-15')])).toBeNull();
    expect(mainSlot([day('2026-12-15'), day('2026-12-16', 'morning')])).toBeNull();
    expect(mainSlot([day('2026-12-15'), day('2026-12-16'), day('2026-12-17', 'morning')])).toBe(
      'evening',
    );
  });

  it('finds the Monday of a week and its seven dates', () => {
    expect(weekStartOf('2026-12-14')).toBe('2026-12-14');
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14');
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28');
    expect(weekDates('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('works out how far a repeat reaches', () => {
    expect(examMonthEnd('2027-02')).toBe('2027-02-28');
    expect(examMonthEnd('2028-02')).toBe('2028-02-29');
    expect(examMonthEnd(null)).toBeNull();
    expect(examMonthEnd('soon')).toBeNull();
    // Four weeks counts the day itself: three more Tuesdays.
    expect(repeatUntil('2026-12-15', '4', null)).toBe('2027-01-05');
    expect(repeatUntil('2026-12-15', 'exam', '2027-02-28')).toBe('2027-02-28');
  });

  it('copies a day to the same weekday every week, keeping days already set', () => {
    const tuesday = day('2026-12-15');
    const ownTime = day('2026-12-29', 'morning');
    expect(weeklyCopies(tuesday, '2027-01-05', [tuesday, ownTime])).toEqual([
      { ...tuesday, date: '2026-12-22' },
      { ...tuesday, date: '2027-01-05' },
    ]);
    expect(weeklyCopies(tuesday, '2026-12-21', [tuesday])).toEqual([]);
  });

  it('groups three or more weekly days with the same times, and a gap ends a run', () => {
    const patterns = weeklyPatterns([
      day('2026-12-15'),
      day('2026-12-22'),
      day('2026-12-29'),
      day('2027-01-12'),
      day('2027-01-19'),
      day('2026-12-17', 'morning'),
      day('2026-12-24', 'morning'),
      day('2026-12-31', 'afternoon'),
    ]);
    expect(patterns).toEqual([
      {
        first: '2026-12-15',
        last: '2026-12-29',
        slot: 'evening',
        start: '18:00',
        end: '21:00',
        dates: ['2026-12-15', '2026-12-22', '2026-12-29'],
      },
    ]);
  });
});
