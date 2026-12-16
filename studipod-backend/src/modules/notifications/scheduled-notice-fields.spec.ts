import { checkTemplate, getEntry, hrefFor } from './notification-catalogue';
import { checkRule, REMINDER_RULE_DEFAULTS, resolveRule } from './reminder-rules';
import { scheduledFields } from './scheduled-notice-fields';
import { SCHEDULED_NOTIFICATIONS } from './scheduled-notification-catalogue';

const lookups = {
  exams: new Map([['gb-final-frca', 'Final FRCA']]),
  requests: new Map([['r1', 'MRCP Part 1']]),
};

describe('scheduled notice words', () => {
  it('fills the exam name, month and days', () => {
    expect(
      scheduledFields(
        'exam.countdown',
        { examId: 'gb-final-frca', month: '2027-03', days: '30' },
        lookups,
      ),
    ).toEqual({ examName: 'Final FRCA', examMonth: 'March 2027', days: '30' });
  });

  it('names a requested exam from the request', () => {
    expect(scheduledFields('exam.request-added', { requestId: 'r1' }, lookups)).toEqual({
      examName: 'MRCP Part 1',
    });
  });

  it('words new people, new exams and the weekly summary', () => {
    expect(
      scheduledFields('partner.new-on-exam', { examId: 'gb-final-frca', count: '3' }, lookups)
        .newPeople,
    ).toBe('3 new people');
    expect(
      scheduledFields('exam.new-in-directory', { examId: 'gb-final-frca', count: '3' }, lookups)
        .newExams,
    ).toBe('Final FRCA and 2 more exams');
    expect(
      scheduledFields(
        'account.weekly-summary',
        { sessions: '2', partners: '0', unread: '1', examId: 'gb-final-frca', examDays: '41' },
        lookups,
      ).weekSummary,
    ).toBe('2 sessions this week, 1 unread conversation and 41 days to Final FRCA');
  });

  it('adds nothing to other notices', () => {
    expect(scheduledFields('session.reminder', { sessionId: 's1' }, lookups)).toEqual({});
  });
});

describe('scheduled notices in the catalogue', () => {
  it('has default words that publish, without long dashes', () => {
    for (const entry of SCHEDULED_NOTIFICATIONS) {
      expect(getEntry(entry.key)).toBe(entry);
      for (const channel of ['push', 'inApp'] as const) {
        const copy = entry.defaults[channel];
        if (!copy) continue;
        expect(checkTemplate(channel, copy)).toBeNull();
        expect(`${copy.title} ${copy.body}`).not.toContain('—');
      }
      expect(entry.sentWhen).not.toContain('—');
    }
  });

  it('keeps push words free of private details', () => {
    for (const entry of SCHEDULED_NOTIFICATIONS) {
      const push = entry.defaults.push;
      if (!push) continue;
      expect(`${push.title} ${push.body}`).not.toMatch(/partnerName|messagePreview|firstName/);
    }
  });

  it('links each notice to the right place', () => {
    expect(hrefFor('account.finish-setup', { step: 'exam-days' })).toBe('/onboarding/exam-days');
    expect(hrefFor('account.finish-setup', { step: '../x' })).toBe('/onboarding');
    expect(hrefFor('exam.countdown', { examId: 'gb-final-frca' })).toBe('/my-exams/gb-final-frca');
    expect(hrefFor('exam.request-added', { requestId: 'r1' })).toBe('/my-exams');
    expect(hrefFor('exam.request-declined', { requestId: 'r1' })).toBe('/exams');
    expect(hrefFor('account.availability-nudge', {})).toBe('/availability');
    expect(hrefFor('partner.new-on-exam', { examId: 'e1' })).toBe('/partners');
    expect(hrefFor('exam.new-in-directory', { examId: 'e1', count: '1' })).toBe('/exams/e1');
    expect(hrefFor('exam.new-in-directory', { examId: 'e1', count: '3' })).toBe('/exams');
    expect(hrefFor('account.weekly-summary', {})).toBe('/home');
  });
});

describe('getting started and updates rules', () => {
  it('accepts the defaults and checks ranges and order', () => {
    expect(checkRule('setup', REMINDER_RULE_DEFAULTS.setup)).toBeNull();
    expect(checkRule('digests', REMINDER_RULE_DEFAULTS.digests)).toBeNull();
    expect(checkRule('setup', { ...REMINDER_RULE_DEFAULTS.setup, sendAtHour: 6 })).toEqual({
      field: 'sendAtHour',
      problem: 'invalid',
    });
    expect(
      checkRule('setup', {
        ...REMINDER_RULE_DEFAULTS.setup,
        finishSetupFirstHours: 72,
        finishSetupSecondDays: 3,
      }),
    ).toEqual({ field: 'finishSetupSecondDays', problem: 'order' });
    expect(
      checkRule('setup', {
        ...REMINDER_RULE_DEFAULTS.setup,
        availabilityFirstDays: 7,
        availabilitySecondDays: 7,
      }),
    ).toEqual({ field: 'availabilitySecondDays', problem: 'order' });
    expect(checkRule('digests', { ...REMINDER_RULE_DEFAULTS.digests, newPeople: 'yes' })).toEqual({
      field: 'newPeople',
      problem: 'invalid',
    });
  });

  it('falls back to the defaults for saved settings that no longer check out', () => {
    expect(resolveRule('digests', { newPeopleEmail: true }).newPeopleEmail).toBe(true);
    expect(resolveRule('setup', { sendAtHour: 99 })).toEqual(REMINDER_RULE_DEFAULTS.setup);
  });
});
