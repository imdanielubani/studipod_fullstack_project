import { isOverdue, screenshotType, ticketReference } from '../../support/support-tickets';
import { describeActivity } from './activity-descriptions';

describe('describeActivity', () => {
  it('describes sign-ins with the place when known', () => {
    expect(describeActivity('admin.auth.sign_in.succeeded', null, 'Lagos, NG')).toBe(
      'Signed in from Lagos, NG',
    );
    expect(describeActivity('admin.auth.sign_in.succeeded', null, null)).toBe('Signed in');
  });

  it('describes catalogue changes and imports by name', () => {
    expect(describeActivity('catalogue.exam.added', { name: 'MRCEM Primary' }, null)).toBe(
      'Added exam MRCEM Primary',
    );
    expect(describeActivity('catalogue.exam.hidden', { examId: 'ng-mdcn' }, null)).toBe(
      'Hid exam ng-mdcn',
    );
    expect(describeActivity('catalogue.level.reordered', {}, null)).toBe(
      'Reordered education levels',
    );
    expect(describeActivity('catalogue.import.completed', { fileName: 'exams-us.csv' }, null)).toBe(
      'Imported exams-us.csv',
    );
  });

  it('leaves out noise', () => {
    expect(describeActivity('admin.auth.sign_in.code_sent', null, null)).toBeNull();
    expect(describeActivity('catalogue.unknown.thing', null, null)).toBeNull();
  });
});

describe('support tickets', () => {
  const at = new Date('2026-12-06T12:00:00Z');
  const ticket = (priority: 'URGENT' | 'LOW', hoursAgo: number) => ({
    status: 'OPEN' as const,
    priority,
    createdAt: new Date(at.getTime() - hoursAgo * 60 * 60 * 1000),
    firstRespondedAt: null,
  });

  it('is overdue past its priority’s reply target', () => {
    expect(isOverdue(ticket('URGENT', 2), at)).toBe(true);
    expect(isOverdue(ticket('LOW', 2), at)).toBe(false);
    expect(isOverdue({ ...ticket('URGENT', 2), firstRespondedAt: at }, at)).toBe(false);
  });

  it('reads the screenshot type from its bytes', () => {
    expect(screenshotType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(screenshotType(Buffer.from('GIF89a'))).toBeNull();
    expect(ticketReference(1042)).toBe('TCK-1042');
  });
});
