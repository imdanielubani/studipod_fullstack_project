import { describe, expect, it } from 'vitest';

import {
  isSameStudyDays,
  mainSlot,
  splitStudyDays,
  studyDaysToSave,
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
});
