import { describe, expect, it } from 'vitest';

import { ApiError } from '@/services/http/api-error';

import type { SessionRule } from '../api/contract';
import {
  fillExamples,
  hasStrayBrace,
  insertField,
  toDisplayText,
  toStoredText,
  unknownFieldsIn,
} from './fields';
import {
  changedBadge,
  failureDetail,
  formatChanged,
  nextStep,
  reasonSentence,
  templateBadge,
  triedLine,
} from './format';
import { channelFromUrl, editHref, templatesHref } from './routes';
import { inactivityChanges, reminderOrderProblem, sessionChanges, unsavedLine } from './rules';

const FIELDS = [
  { key: 'firstName', label: 'first name', example: 'Lena' },
  { key: 'partnerName', label: 'partner name', example: 'Kwame Asante' },
];

describe('message fields', () => {
  it('shows stored placeholders as readable labels and back', () => {
    const shown = toDisplayText('Hi {{firstName}}, {{ partnerName }} wrote', FIELDS);
    expect(shown).toBe('Hi {first name}, {partner name} wrote');
    expect(toStoredText(shown, FIELDS)).toBe('Hi {{firstName}}, {{partnerName}} wrote');
  });

  it('finds unknown fields and stray braces', () => {
    expect(unknownFieldsIn('Hi {First Name} and {nickname} {nickname}', FIELDS)).toEqual([
      'nickname',
    ]);
    expect(hasStrayBrace('Hi {first name')).toBe(true);
    expect(hasStrayBrace('Hi {first name}')).toBe(false);
  });

  it('fills examples and inserts a field at the cursor', () => {
    expect(fillExamples('Hi {first name}, from {partner name}', FIELDS)).toBe(
      'Hi Lena, from Kwame Asante',
    );
    expect(insertField('Hi !', 'first name', { start: 3, end: 3 })).toEqual({
      value: 'Hi {first name}!',
      cursor: 15,
    });
  });
});

describe('notification wording helpers', () => {
  it('labels message status', () => {
    expect(templateBadge({ isAlwaysOn: true, isEnabled: true }).label).toBe('Always on');
    expect(templateBadge({ isAlwaysOn: false, isEnabled: true }).label).toBe('On');
    expect(templateBadge({ isAlwaysOn: false, isEnabled: false }).label).toBe('Off');
  });

  it('writes dates, reasons and attempts plainly', () => {
    expect(formatChanged(null)).toBe('Never');
    expect(formatChanged('2026-08-14T10:00:00.000Z')).toBe('14 Aug 2026');
    expect(changedBadge(null)).toBeNull();
    expect(changedBadge(new Date().toISOString())).toBe('Changed today');
    expect(reasonSentence('invalid-address')).toBe('The address doesn’t exist');
    expect(reasonSentence('brand-new-reason')).toBe('brand new reason');
    expect(nextStep('invalid-address')).toBe('They must change it when they sign in');
    const at = new Date(2026, 11, 12, 7, 21).toISOString();
    expect(triedLine({ attempts: 3, lastTriedAt: at, createdAt: at })).toBe(
      '3 times, last at 7:21 AM',
    );
    expect(triedLine({ attempts: 1, lastTriedAt: null, createdAt: at })).toBe('Once, 7:21 AM');
  });

  it('quotes the request reference when there is one', () => {
    const error = new ApiError({ status: 502, code: 'X', message: 'x', requestId: 'err_n10a3' });
    expect(failureDetail(error)).toBe(
      'Try again. If it keeps happening, quote reference err_n10a3.',
    );
    expect(failureDetail(new Error('x'))).toBe('Try again.');
  });

  it('builds editor addresses and keeps email in its own editor', () => {
    expect(editHref('inApp', 'session.accepted')).toBe('/notifications/in-app/session.accepted');
    expect(editHref('email', 'candidate.session-booked')).toBe(
      '/settings/email-templates/candidate.session-booked',
    );
    expect(channelFromUrl('in-app')).toBe('inApp');
    expect(channelFromUrl('email')).toBeNull();
    expect(templatesHref('push')).toBe('/notifications?channel=push');
  });
});

describe('reminder rules', () => {
  const saved: SessionRule = {
    firstBefore: '24h',
    secondBefore: '1h',
    roomOpen: true,
    missedSession: true,
    ignoreQuietHours: true,
    rateSession: true,
  };

  it('lists turning off feedback requests', () => {
    expect(sessionChanges(saved, { ...saved, rateSession: false })).toEqual([
      { label: 'Ask for feedback', from: 'On', to: 'Off' },
    ]);
  });

  it('lists what changed', () => {
    expect(
      sessionChanges(saved, { ...saved, firstBefore: '48h', secondBefore: null, roomOpen: false }),
    ).toEqual([
      { label: 'First reminder', from: '24 hours before', to: '48 hours before' },
      { label: 'Second reminder', from: '1 hour before', to: 'No second reminder' },
      { label: 'Room is open', from: 'On', to: 'Off' },
    ]);
    expect(
      inactivityChanges(
        { comeBack: false, comeBackAfterDays: 14, examDays: false },
        { comeBack: true, comeBackAfterDays: 7, examDays: false },
      ),
    ).toHaveLength(2);
    expect(unsavedLine(1)).toBe('1 unsaved change');
    expect(unsavedLine(2, 'unpublished')).toBe('2 unpublished changes');
  });

  it('needs the second reminder after the first', () => {
    expect(reminderOrderProblem(saved)).toBeNull();
    const wrong = { ...saved, firstBefore: '2h', secondBefore: '2h' } as unknown as SessionRule;
    expect(reminderOrderProblem(wrong)).toBe('Must be later than the first reminder.');
  });
});
