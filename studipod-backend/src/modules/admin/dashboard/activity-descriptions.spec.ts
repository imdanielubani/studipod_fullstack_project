import { isOverdue, screenshotType, ticketReference } from '../../support/support-tickets';
import { ACTIVITY_ACTIONS, describeActivity } from './activity-descriptions';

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

  it('names candidates by reference only', () => {
    const userId = '0193a0b4-6f1e-7c3a-9d2e-5b8f2f81c0aa';
    expect(describeActivity('admin.users.blocked', { userId }, null)).toBe('Blocked usr_2f81c0aa');
    expect(describeActivity('admin.users.contact_shown', { userId }, null)).toBe(
      'Viewed the contact details of usr_2f81c0aa',
    );
    expect(describeActivity('admin.users.code_sent', { userId }, null)).toBeNull();
  });

  it('describes email template and branding changes, but not test emails', () => {
    expect(describeActivity('admin.emails.template_updated', { name: 'Verify email' }, null)).toBe(
      'Edited the email Verify email',
    );
    expect(describeActivity('admin.emails.template_reset', { name: 'Verify email' }, null)).toBe(
      'Reset the email Verify email',
    );
    expect(describeActivity('admin.emails.branding_updated', { audience: 'staff' }, null)).toBe(
      'Changed the email branding for staff',
    );
    expect(describeActivity('admin.emails.logo_updated', { audience: 'candidate' }, null)).toBe(
      'Changed the email logo for candidates',
    );
    expect(describeActivity('admin.emails.test_sent', { name: 'Verify email' }, null)).toBeNull();
  });

  it('describes matching rule changes', () => {
    expect(
      describeActivity('admin.matching.settings_updated', { changed: ['weights'] }, null),
    ).toBe('Changed the matching rules');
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

describe('moderation activity', () => {
  it('names the report and what was decided', () => {
    expect(
      describeActivity('admin.moderation.decided', { kind: 'warn', case: 'RPT-2059' }, null),
    ).toBe('Warned a candidate on report RPT-2059');
    expect(describeActivity('admin.moderation.closed', { case: 'RPT-2059' }, null)).toBe(
      'Closed report RPT-2059',
    );
    expect(describeActivity('admin.moderation.messages_opened', { case: 'RPT-2060' }, null)).toBe(
      'Opened the reported messages on RPT-2060',
    );
    expect(describeActivity('admin.moderation.closed', null, null)).toBe('Closed a report');
    expect(describeActivity('admin.moderation.code_sent', null, null)).toBeNull();
  });
});

describe('support activity', () => {
  it('names the ticket', () => {
    expect(describeActivity('admin.support.replied', { reference: 'TCK-1042' }, null)).toBe(
      'Replied to ticket TCK-1042',
    );
    expect(describeActivity('admin.support.note_added', {}, null)).toBe('Added a note to a ticket');
    expect(ACTIVITY_ACTIONS).toContain('admin.support.status_changed');
  });
});

describe('help centre activity', () => {
  it('names the article or topic, and the published version', () => {
    expect(
      describeActivity('admin.help.published', { title: 'Cancel or reschedule', version: 2 }, null),
    ).toBe('Published the help article Cancel or reschedule (version 2)');
    expect(describeActivity('admin.help.unpublished', {}, null)).toBe('Unpublished a help article');
    expect(
      describeActivity('admin.help.topic_updated', { title: 'Exams', visible: false }, null),
    ).toBe('Hid the help topic Exams');
    expect(describeActivity('admin.help.topics_reordered', null, null)).toBe(
      'Reordered the help topics',
    );
    expect(ACTIVITY_ACTIONS).toContain('admin.help.draft_saved');
  });
});
