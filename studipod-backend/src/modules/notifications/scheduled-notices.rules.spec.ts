import { REMINDER_RULE_DEFAULTS } from './reminder-rules';
import {
  availabilityDue,
  countdownDue,
  daysBetween,
  examMonthLabel,
  examsOf,
  finishSetupDue,
  hasNews,
  hasStudyDaysAhead,
  homeCountryOf,
  inSendWindow,
  localNow,
  newExamsText,
  newPeopleDue,
  newPeopleSince,
  newPeopleText,
  nextExam,
  resumeStep,
  scheduledRuleAllows,
  weekSummaryText,
  weeklySummaryDue,
} from './scheduled-notices.rules';

const SETUP = REMINDER_RULE_DEFAULTS.setup;
const DIGESTS = REMINDER_RULE_DEFAULTS.digests;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const none = new Set<string>();

describe('localNow and the send window', () => {
  it('reads the local date, hour and weekday in the person’s time zone', () => {
    const at = new Date('2026-12-20T22:30:00Z'); // Sunday in London, Monday in Auckland
    expect(localNow(at, 'Europe/London')).toEqual({ date: '2026-12-20', hour: 22, weekday: 6 });
    expect(localNow(at, 'Pacific/Auckland')).toEqual({ date: '2026-12-21', hour: 11, weekday: 0 });
  });

  it('falls back to UTC for a missing or unknown zone', () => {
    const at = new Date('2026-12-16T08:00:00Z');
    expect(localNow(at, null).hour).toBe(8);
    expect(localNow(at, 'Mars/Olympus').hour).toBe(8);
  });

  it('sends from the admin’s hour to 21:00 local time', () => {
    const at = (hour: number) => ({ date: '2026-12-16', hour, weekday: 2 });
    expect(inSendWindow(at(8), 9)).toBe(false);
    expect(inSendWindow(at(9), 9)).toBe(true);
    expect(inSendWindow(at(20), 9)).toBe(true);
    expect(inSendWindow(at(21), 9)).toBe(false);
  });
});

describe('finish setting up', () => {
  const signedUp = new Date('2026-12-10T10:00:00Z');
  const after = (ms: number) => new Date(signedUp.getTime() + ms);

  it('is not due in the first 24 hours', () => {
    expect(finishSetupDue(signedUp, after(23 * HOUR), SETUP, none)).toBeNull();
  });

  it('sends the first after 24 hours and the second after 3 days, each once', () => {
    expect(finishSetupDue(signedUp, after(24 * HOUR), SETUP, none)).toBe('first');
    expect(finishSetupDue(signedUp, after(30 * HOUR), SETUP, new Set(['first']))).toBeNull();
    expect(finishSetupDue(signedUp, after(3 * DAY), SETUP, new Set(['first']))).toBe('second');
    expect(
      finishSetupDue(signedUp, after(3 * DAY + HOUR), SETUP, new Set(['first', 'second'])),
    ).toBeNull();
  });

  it('skips a missed first once the second is due, and stops after the grace period', () => {
    expect(finishSetupDue(signedUp, after(3 * DAY), SETUP, none)).toBe('second');
    expect(finishSetupDue(signedUp, after(5 * DAY + HOUR), SETUP, none)).toBeNull();
  });

  it('follows the administrator’s timings and switch', () => {
    const rule = { ...SETUP, finishSetupFirstHours: 48, finishSetupSecondDays: 5 };
    expect(finishSetupDue(signedUp, after(30 * HOUR), rule, none)).toBeNull();
    expect(finishSetupDue(signedUp, after(48 * HOUR), rule, none)).toBe('first');
    expect(
      finishSetupDue(signedUp, after(48 * HOUR), { ...SETUP, finishSetup: false }, none),
    ).toBeNull();
  });

  it('links to the first step not done yet', () => {
    expect(resumeStep([])).toBe('welcome');
    expect(resumeStep(['welcome', 'location'])).toBe('profession');
    expect(resumeStep(['welcome', 'location', 'profession', 'exam'])).toBe('exam-days');
  });
});

describe('exam countdown', () => {
  it('uses the 1st of the exam month: 30, 7 and 1 days before', () => {
    expect(countdownDue('2027-01-30', '2027-03')).toBe(30);
    expect(countdownDue('2027-02-22', '2027-03')).toBe(7);
    expect(countdownDue('2027-02-28', '2027-03')).toBe(1);
    expect(countdownDue('2027-02-27', '2027-03')).toBeNull();
    expect(countdownDue('2027-03-01', '2027-03')).toBeNull();
    expect(countdownDue('2027-02-01', 'March')).toBeNull();
  });

  it('counts across a year end', () => {
    expect(daysBetween('2026-12-02', '2027-01-01')).toBe(30);
    expect(countdownDue('2026-12-02', '2027-01')).toBe(30);
  });

  it('names the month for the words', () => {
    expect(examMonthLabel('2027-03')).toBe('March 2027');
    expect(examMonthLabel('nope')).toBe('');
  });

  it('reads the exams from onboarding answers, ignoring malformed ones', () => {
    const answers = {
      exam: {
        exams: [{ examId: 'gb-final-frca', month: '2027-03' }, { examId: 'x', month: null }, {}],
      },
      location: { homeCountry: 'GB' },
    };
    expect(examsOf(answers)).toEqual([
      { examId: 'gb-final-frca', month: '2027-03' },
      { examId: 'x', month: null },
    ]);
    expect(examsOf(null)).toEqual([]);
    expect(homeCountryOf(answers)).toBe('GB');
  });

  it('finds the next exam month, with 0 for this month', () => {
    const exams = [
      { examId: 'later', month: '2027-06' },
      { examId: 'soon', month: '2027-01' },
      { examId: 'past', month: '2026-10' },
    ];
    expect(nextExam(exams, '2026-12-16')).toEqual({ examId: 'soon', days: 16 });
    expect(nextExam(exams, '2027-01-20')).toEqual({ examId: 'soon', days: 0 });
    expect(nextExam([{ examId: 'x', month: null }], '2026-12-16')).toBeNull();
  });
});

describe('availability nudge', () => {
  const finished = new Date('2026-12-01T12:00:00Z');
  const after = (ms: number) => new Date(finished.getTime() + ms);

  it('goes 2 days and 7 days after finishing onboarding, once each', () => {
    expect(availabilityDue(finished, after(DAY), SETUP, none)).toBeNull();
    expect(availabilityDue(finished, after(2 * DAY), SETUP, none)).toBe('first');
    expect(availabilityDue(finished, after(3 * DAY), SETUP, new Set(['first']))).toBeNull();
    expect(availabilityDue(finished, after(7 * DAY), SETUP, new Set(['first']))).toBe('second');
    expect(availabilityDue(finished, after(10 * DAY), SETUP, none)).toBeNull();
  });

  it('only counts study days from today on', () => {
    const answers = { 'exam-days': { days: [{ date: '2026-12-10' }] } };
    expect(hasStudyDaysAhead(answers, '2026-12-09')).toBe(true);
    expect(hasStudyDaysAhead(answers, '2026-12-10')).toBe(true);
    expect(hasStudyDaysAhead(answers, '2026-12-11')).toBe(false);
    expect(hasStudyDaysAhead({}, '2026-12-11')).toBe(false);
  });
});

describe('new people on your exam', () => {
  const now = new Date('2026-12-16T09:00:00Z');

  it('goes at most once a week', () => {
    expect(newPeopleDue(null, now, DIGESTS)).toBe(true);
    expect(newPeopleDue(new Date(now.getTime() - 3 * DAY), now, DIGESTS)).toBe(false);
    expect(newPeopleDue(new Date(now.getTime() - 7 * DAY), now, DIGESTS)).toBe(true);
    expect(newPeopleDue(null, now, { ...DIGESTS, newPeople: false })).toBe(false);
  });

  it('counts people since the last notice, and within a week at most', () => {
    const recent = new Date(now.getTime() - 2 * DAY);
    expect(newPeopleSince(recent, now)).toEqual(recent);
    expect(newPeopleSince(null, now)).toEqual(new Date(now.getTime() - 7 * DAY));
    expect(newPeopleSince(new Date(now.getTime() - 30 * DAY), now)).toEqual(
      new Date(now.getTime() - 7 * DAY),
    );
  });

  it('words the count', () => {
    expect(newPeopleText(1)).toBe('1 new person');
    expect(newPeopleText(3)).toBe('3 new people');
    expect(newExamsText('Final FRCA', 1)).toBe('Final FRCA');
    expect(newExamsText('Final FRCA', 2)).toBe('Final FRCA and 1 more exam');
    expect(newExamsText('Final FRCA', 4)).toBe('Final FRCA and 3 more exams');
  });
});

describe('weekly summary', () => {
  it('is due on Monday in the window, local time', () => {
    const monday = { date: '2026-12-21', hour: 9, weekday: 0 };
    expect(weeklySummaryDue(monday, DIGESTS, 9)).toBe(true);
    expect(weeklySummaryDue({ ...monday, hour: 8 }, DIGESTS, 9)).toBe(false);
    expect(weeklySummaryDue({ ...monday, weekday: 1 }, DIGESTS, 9)).toBe(false);
    expect(weeklySummaryDue(monday, { ...DIGESTS, weeklySummary: false }, 9)).toBe(false);
  });

  it('is skipped when there is nothing new', () => {
    expect(hasNews({ sessions: 0, partners: 0, unread: 0, examDays: 30 })).toBe(false);
    expect(hasNews({ sessions: 0, partners: 0, unread: 2, examDays: null })).toBe(true);
  });

  it('puts the week in one line', () => {
    expect(
      weekSummaryText({ sessions: 2, partners: 1, unread: 4, examDays: 41 }, 'Final FRCA'),
    ).toBe('2 sessions this week, 1 new partner, 4 unread conversations and 41 days to Final FRCA');
    expect(weekSummaryText({ sessions: 1, partners: 0, unread: 0, examDays: null }, null)).toBe(
      '1 session this week',
    );
    expect(
      weekSummaryText({ sessions: 0, partners: 0, unread: 1, examDays: 0 }, 'Final FRCA'),
    ).toBe('0 sessions this week, 1 unread conversation and Final FRCA this month');
  });
});

describe('administrator switches per channel', () => {
  const rules = { setup: SETUP, digests: DIGESTS };

  it('leaves email off for new people and push off for new exams and the summary by default', () => {
    expect(scheduledRuleAllows('partner.new-on-exam', 'inApp', rules)).toBe(true);
    expect(scheduledRuleAllows('partner.new-on-exam', 'email', rules)).toBe(false);
    expect(scheduledRuleAllows('exam.new-in-directory', 'push', rules)).toBe(false);
    expect(scheduledRuleAllows('account.weekly-summary', 'push', rules)).toBe(false);
    expect(scheduledRuleAllows('account.weekly-summary', 'email', rules)).toBe(true);
  });

  it('turns a whole notice off', () => {
    const off = { setup: { ...SETUP, examCountdown: false }, digests: DIGESTS };
    expect(scheduledRuleAllows('exam.countdown', 'inApp', off)).toBe(false);
    expect(scheduledRuleAllows('exam.tomorrow', 'push', off)).toBe(false);
    expect(scheduledRuleAllows('session.reminder', 'push', off)).toBe(true);
  });
});
