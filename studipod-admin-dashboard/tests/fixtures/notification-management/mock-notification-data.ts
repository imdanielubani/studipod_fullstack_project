import { personAt } from '@tests/fixtures/moderation-management/mock-moderation-data';

import {
  EVERYONE,
  type AdminRef,
  type Announcement,
  type AnnouncementAudience,
  type AudienceFilter,
  type AudienceOption,
  type AudienceOptions,
  type Channel,
  type DeliveryStatus,
  type NotificationGroup,
  type ReasonCode,
  type TemplateField,
} from '@/features/notification-management/api/contract';

/**
 * Sample data for the development notifications API. The messages are the ones the
 * backend catalogue sends (no billing or study group messages here), plus the
 * account emails that are always on. Candidates are the same people as the users mock.
 */
export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export const ME: AdminRef = { id: 'adm_1', name: 'Daniel Ubani' };
export const KEMI: AdminRef = { id: 'adm_2', name: 'Kemi Adeyemi' };

export const FIELD_LABELS: Record<string, { label: string; example: string }> = {
  firstName: { label: 'first name', example: 'Chiamaka' },
  partnerName: { label: 'partner name', example: 'Rahul Menon' },
  sessionTitle: { label: 'session title', example: 'IELTS Academic speaking' },
  sessionTime: { label: 'session time', example: 'Thu 18 Dec, 7:00 PM' },
  sessionLength: { label: 'session length', example: '45 minutes' },
  messagePreview: { label: 'message preview', example: 'Are you free on Thursday evening?' },
  count: { label: 'count', example: '3' },
  link: { label: 'link', example: 'studipod.com/sessions' },
  announcementTitle: { label: 'announcement title', example: 'New: study groups' },
  announcementBody: {
    label: 'announcement message',
    example: 'Create a study group for your exam and invite your partners.',
  },
  groupName: { label: 'group name', example: 'Final FRCA, Sep 2027' },
  reaction: { label: 'reaction', example: '👍' },
  examName: { label: 'exam name', example: 'Final FRCA' },
  examMonth: { label: 'exam month', example: 'March 2027' },
  days: { label: 'days', example: '30' },
  newPeople: { label: 'new people', example: '3 new people' },
  newExams: { label: 'new exams', example: 'Final FRCA and 2 more exams' },
  weekSummary: {
    label: 'week summary',
    example: '2 sessions this week, 1 new partner and 41 days to Final FRCA',
  },
  feedItem: { label: 'feed item', example: 'post' },
  postPreview: { label: 'post preview', example: 'My oxygen cascade notes' },
  commentPreview: { label: 'comment preview', example: 'Brilliant, saving this for Thursday.' },
};

export const fieldsOf = (keys: ReadonlyArray<string>): TemplateField[] =>
  keys.map((key) => ({ key, ...(FIELD_LABELS[key] ?? { label: key, example: key }) }));

const SESSION_FIELDS = [
  'firstName',
  'partnerName',
  'sessionTitle',
  'sessionTime',
  'sessionLength',
  'link',
];

type Wording = { title: string; body: string };

export type CatalogueEntry = {
  key: string;
  group: NotificationGroup;
  name: string;
  sentWhen: string;
  isAlwaysOn: boolean;
  /** Email template key for the email version, when there is one. */
  emailKey?: string;
  /** Off until an administrator turns it on. */
  isOffByDefault?: boolean;
  fields: ReadonlyArray<string>;
  push?: Wording;
  inApp?: Wording;
};

/** Things people do (event-notification-catalogue.ts in the backend). */
const EVENT_CATALOGUE: ReadonlyArray<CatalogueEntry> = [
  {
    key: 'group.removed',
    group: 'groups',
    name: 'Removed from a group',
    sentWhen: 'A group admin, moderator or StudiPod administrator removes them from a study group',
    isAlwaysOn: false,
    emailKey: 'candidate.group-removed',
    fields: ['firstName', 'groupName', 'link'],
    push: {
      title: 'Removed from a study group',
      body: 'You were removed from {{groupName}}. You can still join other groups.',
    },
    inApp: {
      title: 'Removed from a study group',
      body: 'You were removed from {{groupName}}. You can still join other groups.',
    },
  },
  {
    key: 'group.made-moderator',
    group: 'groups',
    name: 'Made a moderator',
    sentWhen: 'The group admin makes them a moderator',
    isAlwaysOn: false,
    fields: ['firstName', 'groupName', 'link'],
    push: {
      title: 'You’re a moderator now',
      body: 'You’re now a moderator of {{groupName}}. You can invite people and remove members.',
    },
    inApp: {
      title: 'You’re a moderator now',
      body: 'You’re now a moderator of {{groupName}}. You can invite people and remove members.',
    },
  },
  {
    key: 'group.no-longer-moderator',
    group: 'groups',
    name: 'No longer a moderator',
    sentWhen: 'The group admin makes them a member again',
    isAlwaysOn: false,
    fields: ['firstName', 'groupName', 'link'],
    push: {
      title: 'You’re no longer a moderator',
      body: 'You’re a member of {{groupName}} again. Invitations you sent were withdrawn.',
    },
    inApp: {
      title: 'You’re no longer a moderator',
      body: 'You’re a member of {{groupName}} again. Invitations you sent were withdrawn.',
    },
  },
  {
    key: 'group.made-owner',
    group: 'groups',
    name: 'Made the group admin',
    sentWhen: 'The group admin or a StudiPod administrator hands the group to them',
    isAlwaysOn: false,
    emailKey: 'candidate.group-owner',
    fields: ['firstName', 'groupName', 'link'],
    push: {
      title: 'You’re a study group admin now',
      body: 'You’re now the admin of {{groupName}}. You can edit it, choose moderators and invite people.',
    },
    inApp: {
      title: 'You’re a study group admin now',
      body: 'You’re now the admin of {{groupName}}. You can edit it, choose moderators and invite people.',
    },
  },
  {
    key: 'group.deleted',
    group: 'groups',
    name: 'Group deleted',
    sentWhen: 'The group admin or a StudiPod administrator deletes a group they were in',
    isAlwaysOn: false,
    emailKey: 'candidate.group-deleted',
    fields: ['firstName', 'groupName', 'link'],
    push: {
      title: 'Study group deleted',
      body: '{{groupName}} was deleted and its chat is closed.',
    },
    inApp: {
      title: 'Study group deleted',
      body: '{{groupName}} was deleted and its chat is closed.',
    },
  },
  {
    key: 'group.member-joined',
    group: 'groups',
    name: 'New member',
    sentWhen:
      'Someone joins or accepts an invitation, to the group admin and moderators. One notice per group each hour',
    isAlwaysOn: false,
    fields: ['firstName', 'partnerName', 'groupName', 'count', 'link'],
    push: { title: 'New member in {{groupName}}', body: '{{partnerName}} joined {{groupName}}.' },
    inApp: { title: 'New member in {{groupName}}', body: '{{partnerName}} joined {{groupName}}.' },
  },
  {
    key: 'group.mention',
    group: 'messages',
    name: 'Mentioned in a group',
    sentWhen: 'Someone mentions them in a group chat, even when they muted the group',
    isAlwaysOn: false,
    fields: ['firstName', 'partnerName', 'groupName', 'messagePreview', 'link'],
    push: {
      title: '{{groupName}}',
      body: '{{partnerName}} mentioned you: {{messagePreview}}',
    },
    inApp: {
      title: '{{partnerName}} mentioned you in {{groupName}}',
      body: '{{messagePreview}}',
    },
  },
  {
    key: 'message.reaction',
    group: 'messages',
    name: 'Reaction to a message',
    sentWhen: 'Someone reacts to their message. One notice per message each hour',
    isAlwaysOn: false,
    fields: ['firstName', 'partnerName', 'reaction', 'messagePreview', 'count', 'link'],
    push: { title: '{{partnerName}} reacted {{reaction}}', body: '{{messagePreview}}' },
    inApp: {
      title: '{{partnerName}} reacted to your message',
      body: '{{reaction}} {{messagePreview}}',
    },
  },
  {
    key: 'session.partner-waiting',
    group: 'sessions',
    name: 'Partner waiting in the room',
    sentWhen: 'About 2 minutes after the start, when their partner is in the room and they aren’t',
    isAlwaysOn: false,
    fields: SESSION_FIELDS,
    push: {
      title: '{{partnerName}} is waiting for you',
      body: '{{sessionTitle}} has started and {{partnerName}} is in the room. Join now.',
    },
    inApp: {
      title: '{{partnerName}} is waiting for you',
      body: '{{sessionTitle}} has started and {{partnerName}} is in the room. Join now.',
    },
  },
  {
    key: 'partner.request-expiring',
    group: 'partners',
    name: 'Partner request expiring',
    sentWhen: '24 hours before a partner request they haven’t answered expires',
    isAlwaysOn: false,
    emailKey: 'candidate.partner-request-expiring',
    fields: ['firstName', 'partnerName', 'link'],
    push: {
      title: 'Partner request expires soon',
      body: '{{partnerName}}’s request expires tomorrow. Accept or decline it in Find partners.',
    },
    inApp: {
      title: 'Partner request expires soon',
      body: '{{partnerName}}’s request expires tomorrow. Accept or decline it in Find partners.',
    },
  },
  {
    key: 'feed.like',
    group: 'feed',
    name: 'Like on your post',
    sentWhen: 'Someone likes their post or reel. One notice per post each hour, each person once',
    isAlwaysOn: false,
    fields: ['firstName', 'partnerName', 'feedItem', 'postPreview', 'count', 'link'],
    push: { title: '{{partnerName}} liked your {{feedItem}}', body: '{{postPreview}}' },
    inApp: { title: '{{partnerName}} liked your {{feedItem}}', body: '{{postPreview}}' },
  },
  {
    key: 'feed.comment',
    group: 'feed',
    name: 'Comment on your post',
    sentWhen: 'Someone comments on their post or reel, or replies to a comment on it',
    isAlwaysOn: false,
    fields: ['firstName', 'partnerName', 'feedItem', 'commentPreview', 'link'],
    push: { title: '{{partnerName}} commented on your {{feedItem}}', body: '{{commentPreview}}' },
    inApp: { title: '{{partnerName}} commented on your {{feedItem}}', body: '{{commentPreview}}' },
  },
  {
    key: 'feed.reply',
    group: 'feed',
    name: 'Reply to your comment',
    sentWhen: 'Someone replies to their comment on a post or reel',
    isAlwaysOn: false,
    fields: ['firstName', 'partnerName', 'feedItem', 'commentPreview', 'link'],
    push: { title: '{{partnerName}} replied to your comment', body: '{{commentPreview}}' },
    inApp: { title: '{{partnerName}} replied to your comment', body: '{{commentPreview}}' },
  },
  {
    key: 'feed.comment-like',
    group: 'feed',
    name: 'Like on your comment',
    sentWhen:
      'Someone likes their comment or reply on a post or reel. One notice per comment each hour, each person once',
    isAlwaysOn: false,
    fields: ['firstName', 'partnerName', 'feedItem', 'commentPreview', 'link'],
    push: { title: '{{partnerName}} liked your comment', body: '{{commentPreview}}' },
    inApp: { title: '{{partnerName}} liked your comment', body: '{{commentPreview}}' },
  },
];

/** Scheduled reminders and digests (scheduled-notification-catalogue.ts in the backend). */
const SCHEDULED_CATALOGUE: ReadonlyArray<CatalogueEntry> = [
  {
    key: 'account.finish-setup',
    group: 'reminders',
    name: 'Finish setting up',
    sentWhen: 'About 24 hours and 3 days after sign-up, until the profile is finished',
    isAlwaysOn: false,
    emailKey: 'candidate.finish-setup',
    fields: ['firstName', 'link'],
    push: {
      title: 'Finish setting up StudiPod',
      body: 'Pick up where you left off and start meeting study partners.',
    },
    inApp: {
      title: 'Finish setting up StudiPod',
      body: 'You’re a few steps from meeting study partners, {{firstName}}. Pick up where you left off.',
    },
  },
  {
    key: 'exam.countdown',
    group: 'reminders',
    name: 'Exam countdown',
    sentWhen: '30 days and 7 days before the month of an exam they added',
    isAlwaysOn: false,
    emailKey: 'candidate.exam-countdown',
    fields: ['firstName', 'examName', 'examMonth', 'days', 'link'],
    push: {
      title: '{{days}} days until {{examMonth}}',
      body: '{{examName}} is in {{examMonth}}. Plan your study sessions with your partners now.',
    },
    inApp: {
      title: '{{days}} days until {{examMonth}}',
      body: '{{examName}} is in {{examMonth}}. Plan your study sessions with your partners now.',
    },
  },
  {
    key: 'exam.tomorrow',
    group: 'reminders',
    name: 'Exam month starts tomorrow',
    sentWhen: 'The day before the month of an exam they added starts',
    isAlwaysOn: false,
    fields: ['firstName', 'examName', 'examMonth', 'link'],
    push: {
      title: 'Your exam month starts tomorrow',
      body: '{{examName}} is this month. Keep going: you’re nearly there.',
    },
    inApp: {
      title: 'Your exam month starts tomorrow',
      body: '{{examName}} is this month. Keep going, {{firstName}}: you’re nearly there.',
    },
  },
  {
    key: 'exam.request-added',
    group: 'updates',
    name: 'Exam request added',
    sentWhen: 'An administrator adds the exam they asked for with Request it',
    isAlwaysOn: false,
    fields: ['firstName', 'examName', 'link'],
    push: {
      title: '{{examName}} is on StudiPod',
      body: 'We added {{examName}}, the exam you asked for. Find partners preparing for it.',
    },
    inApp: {
      title: '{{examName}} is on StudiPod',
      body: 'We added {{examName}}, the exam you asked for. Find partners preparing for it.',
    },
  },
  {
    key: 'exam.request-declined',
    group: 'updates',
    name: 'Exam request not added',
    sentWhen: 'An administrator decides not to add the exam they asked for',
    isAlwaysOn: false,
    fields: ['firstName', 'examName', 'link'],
    push: {
      title: 'About your exam request',
      body: 'We couldn’t add {{examName}} for now. We emailed you the details.',
    },
    inApp: {
      title: 'About your exam request',
      body: 'We couldn’t add {{examName}} for now. We emailed you the details.',
    },
  },
  {
    key: 'account.availability-nudge',
    group: 'reminders',
    name: 'Add your study days',
    sentWhen: '2 days and 7 days after finishing set-up without study days',
    isAlwaysOn: false,
    emailKey: 'candidate.availability-nudge',
    fields: ['firstName', 'link'],
    push: {
      title: 'Add your study days',
      body: 'Partners find you by when you’re free. Add the days and times you can study.',
    },
    inApp: {
      title: 'Add your study days',
      body: 'Partners find you by when you’re free. Add the days and times you can study.',
    },
  },
  {
    key: 'partner.new-on-exam',
    group: 'updates',
    name: 'New people on your exam',
    sentWhen: 'At most once a week, when new people start preparing for their exam',
    isAlwaysOn: false,
    emailKey: 'candidate.new-people',
    fields: ['firstName', 'examName', 'newPeople', 'link'],
    push: {
      title: 'New people preparing for {{examName}}',
      body: '{{newPeople}} started preparing for {{examName}}. Say hello in Find partners.',
    },
    inApp: {
      title: 'New people preparing for {{examName}}',
      body: '{{newPeople}} started preparing for {{examName}}. Say hello in Find partners.',
    },
  },
  {
    key: 'exam.new-in-directory',
    group: 'updates',
    name: 'New in the Exam directory',
    sentWhen: 'Once a day, when exams are added for their home country',
    isAlwaysOn: false,
    fields: ['firstName', 'examName', 'newExams', 'link'],
    push: {
      title: 'New in the Exam directory',
      body: 'Just added for your country: {{newExams}}. See who’s preparing.',
    },
    inApp: {
      title: 'New in the Exam directory',
      body: 'Just added for your country: {{newExams}}. See who’s preparing.',
    },
  },
  {
    key: 'account.weekly-summary',
    group: 'updates',
    name: 'Weekly summary',
    sentWhen: 'Monday morning, when there is something new',
    isAlwaysOn: false,
    emailKey: 'candidate.weekly-summary',
    fields: ['firstName', 'weekSummary', 'link'],
    push: { title: 'Your week on StudiPod', body: '{{weekSummary}}.' },
    inApp: { title: 'Your week on StudiPod', body: '{{weekSummary}}.' },
  },
];

/** The backend catalogue (notification-catalogue.ts), in the order the lists show it. */
export const CATALOGUE: ReadonlyArray<CatalogueEntry> = [
  {
    key: 'message.received',
    group: 'messages',
    name: 'New message',
    sentWhen: 'Someone writes to you',
    isAlwaysOn: false,
    emailKey: 'candidate.new-message',
    fields: ['firstName', 'partnerName', 'messagePreview', 'count', 'link'],
    push: { title: '{{partnerName}}', body: '{{messagePreview}}' },
    inApp: { title: 'New message from {{partnerName}}', body: '{{messagePreview}}' },
  },
  {
    key: 'session.requested',
    group: 'sessions',
    name: 'New session request',
    sentWhen: 'Someone asks for a session',
    isAlwaysOn: false,
    emailKey: 'candidate.session-requested',
    fields: SESSION_FIELDS,
    push: {
      title: 'New session request',
      body: '{{partnerName}} asked to study {{sessionTitle}} on {{sessionTime}}.',
    },
    inApp: {
      title: '{{partnerName}} asked for a session',
      body: '{{sessionTitle}} on {{sessionTime}}. Accept, decline or suggest a new time.',
    },
  },
  {
    key: 'session.accepted',
    group: 'sessions',
    name: 'Session booked',
    sentWhen: 'A session is booked',
    isAlwaysOn: false,
    emailKey: 'candidate.session-booked',
    fields: SESSION_FIELDS,
    push: {
      title: 'Session booked',
      body: 'You’re studying {{sessionTitle}} with {{partnerName}} on {{sessionTime}}.',
    },
    inApp: {
      title: 'Session booked with {{partnerName}}',
      body: '{{sessionTitle}} on {{sessionTime}}, {{sessionLength}}.',
    },
  },
  {
    key: 'session.declined',
    group: 'sessions',
    name: 'Request declined',
    sentWhen: 'A session request is declined',
    isAlwaysOn: false,
    emailKey: 'candidate.session-declined',
    fields: SESSION_FIELDS,
    push: {
      title: 'Request declined',
      body: '{{partnerName}} can’t make {{sessionTitle}}. Try another time.',
    },
    inApp: {
      title: '{{partnerName}} declined your request',
      body: 'They can’t make {{sessionTitle}} on {{sessionTime}}. Try another time.',
    },
  },
  {
    key: 'session.moved',
    group: 'sessions',
    name: 'Session moved',
    sentWhen: 'A new time is suggested or accepted',
    isAlwaysOn: false,
    emailKey: 'candidate.session-moved',
    fields: SESSION_FIELDS,
    push: {
      title: 'Session moved',
      body: '{{partnerName}} suggested a new time for {{sessionTitle}}: {{sessionTime}}.',
    },
    inApp: {
      title: 'New time for {{sessionTitle}}',
      body: '{{partnerName}} suggested {{sessionTime}}.',
    },
  },
  {
    key: 'session.cancelled',
    group: 'sessions',
    name: 'Session cancelled',
    sentWhen: 'A session is cancelled',
    isAlwaysOn: false,
    emailKey: 'candidate.session-cancelled',
    fields: SESSION_FIELDS,
    push: {
      title: 'Session cancelled',
      body: '{{partnerName}} cancelled {{sessionTitle}} on {{sessionTime}}.',
    },
    inApp: {
      title: '{{partnerName}} cancelled a session',
      body: '{{sessionTitle}} on {{sessionTime}} won’t go ahead.',
    },
  },
  {
    key: 'session.feedback',
    group: 'sessions',
    name: 'Rate your session',
    sentWhen:
      '15 minutes after a session you took part in ends, if you haven’t given feedback. Reminder rules › Session can turn it off.',
    isAlwaysOn: false,
    fields: SESSION_FIELDS,
    push: { title: 'Rate your session', body: 'How was your session with {{partnerName}}?' },
    inApp: { title: 'Rate your session', body: 'How was your session with {{partnerName}}?' },
  },
  {
    key: 'partner.request-received',
    group: 'partners',
    name: 'Partner request',
    sentWhen: 'Someone asks to be their study partner',
    isAlwaysOn: false,
    emailKey: 'candidate.partner-request',
    fields: ['firstName', 'partnerName', 'link'],
    push: { title: 'New partner request', body: '{{partnerName}} wants to be your study partner.' },
    inApp: {
      title: 'New partner request',
      body: '{{partnerName}} wants to be your study partner.',
    },
  },
  {
    key: 'partner.request-accepted',
    group: 'partners',
    name: 'Partner request accepted',
    sentWhen: 'Someone accepts their partner request',
    isAlwaysOn: false,
    emailKey: 'candidate.partner-accepted',
    fields: ['firstName', 'partnerName', 'link'],
    push: {
      title: 'Partner request accepted',
      body: '{{partnerName}} accepted your request. You can message them now.',
    },
    inApp: {
      title: 'Partner request accepted',
      body: '{{partnerName}} accepted your request. You can message them now.',
    },
  },
  {
    key: 'session.reminder',
    group: 'reminders',
    name: 'Session reminder',
    sentWhen: 'Before a session, as set in Reminder rules',
    isAlwaysOn: false,
    emailKey: 'candidate.session-reminder',
    fields: SESSION_FIELDS,
    push: {
      title: 'Your session starts soon',
      body: 'You’re studying {{sessionTitle}} with {{partnerName}} at {{sessionTime}}.',
    },
    inApp: {
      title: 'Session with {{partnerName}} soon',
      body: '{{sessionTitle}} at {{sessionTime}}, {{sessionLength}}.',
    },
  },
  {
    key: 'session.room-open',
    group: 'reminders',
    name: 'Room is open',
    sentWhen: '10 minutes before a session',
    isAlwaysOn: false,
    fields: SESSION_FIELDS,
    push: { title: 'Your room is open', body: 'Join {{partnerName}} for {{sessionTitle}}.' },
    inApp: {
      title: 'Your room is open',
      body: '{{partnerName}} can join you for {{sessionTitle}} now.',
    },
  },
  {
    key: 'session.missed',
    group: 'reminders',
    name: 'Missed session',
    sentWhen: 'Someone doesn’t join',
    isAlwaysOn: false,
    emailKey: 'candidate.missed-session',
    fields: SESSION_FIELDS,
  },
  {
    key: 'account.announcement',
    group: 'announcements',
    name: 'Announcement',
    sentWhen: 'An administrator sends an announcement',
    isAlwaysOn: false,
    emailKey: 'candidate.announcement',
    fields: ['firstName', 'announcementTitle', 'announcementBody', 'link'],
    push: { title: '{{announcementTitle}}', body: '{{announcementBody}}' },
    inApp: { title: '{{announcementTitle}}', body: '{{announcementBody}}' },
  },
  {
    key: 'moderation.notice',
    group: 'account',
    name: 'Decision about your account',
    sentWhen: 'A moderator decides on a report',
    isAlwaysOn: true,
    fields: ['firstName', 'link'],
    inApp: {
      title: 'A decision about your account',
      body: 'Open Account standing to see what it means for you.',
    },
  },
  {
    key: 'moderation.report-reviewed',
    group: 'account',
    name: 'Report reviewed',
    sentWhen: 'A report they made is reviewed',
    isAlwaysOn: true,
    fields: ['firstName', 'link'],
    inApp: {
      title: 'We reviewed your report',
      body: 'Thank you for telling us. Open Account standing to see the outcome.',
    },
  },
  {
    key: 'moderation.appeal-answered',
    group: 'account',
    name: 'Appeal answered',
    sentWhen: 'An appeal is answered',
    isAlwaysOn: true,
    fields: ['firstName', 'link'],
    inApp: { title: 'Your appeal was answered', body: 'Open Account standing to read the answer.' },
  },
  {
    key: 'account.come-back',
    group: 'reminders',
    name: 'Come back',
    sentWhen: 'After 14 days without studying',
    isAlwaysOn: false,
    isOffByDefault: true,
    emailKey: 'candidate.come-back',
    fields: ['firstName', 'link'],
  },
  {
    key: 'account.exam-day',
    group: 'reminders',
    name: 'Exam day',
    sentWhen: 'Before an exam day they added',
    isAlwaysOn: false,
    isOffByDefault: true,
    emailKey: 'candidate.exam-day',
    fields: ['firstName', 'link'],
    push: {
      title: 'Your exam is coming up',
      body: 'Good luck, {{firstName}}. Plan one last practice session.',
    },
  },
  ...SCHEDULED_CATALOGUE,
  ...EVENT_CATALOGUE,
];

/** Account emails that already exist and can't be turned off. */
export const ALWAYS_ON_EMAILS: ReadonlyArray<{ key: string; name: string; sentWhen: string }> = [
  { key: 'candidate.verify-email', name: 'Verify email', sentWhen: 'Someone signs up' },
  { key: 'candidate.password-reset', name: 'Reset password', sentWhen: 'Someone forgets it' },
  {
    key: 'candidate.password-changed',
    name: 'Password changed',
    sentWhen: 'A password is changed',
  },
  {
    key: 'candidate.deactivation-requested',
    name: 'Delete request received',
    sentWhen: 'Someone asks to be deleted',
  },
  { key: 'candidate.account-closed', name: 'Account closed', sentWhen: 'An account is closed' },
  {
    key: 'candidate.moderation-suspended',
    name: 'Account suspended',
    sentWhen: 'A moderator suspends someone',
  },
  {
    key: 'candidate.appeal-answered',
    name: 'Appeal answered',
    sentWhen: 'An appeal is answered',
  },
];

/** Messages sent in the last 7 days, per message and channel (sample numbers). */
export function sampleSentCount(key: string, channel: Channel): number {
  if (key === 'account.come-back' || key === 'account.exam-day') return 0;
  const seed = [...`${key}:${channel}`].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (seed * 37) % 4200;
}

export type MockDelivery = {
  id: string;
  key: string;
  name: string;
  channel: Channel;
  person: number;
  status: DeliveryStatus;
  reason: ReasonCode | null;
  attempts: number;
  createdAt: number;
  lastTriedAt: number | null;
  ref: Record<string, string> | null;
  why: string;
  canSendAgain: boolean;
  /** When a message sent again arrives (sending turns into delivered). */
  settlesAt?: number;
  /** Sending it again fails, so the failure popup can be seen. */
  failsAgain?: boolean;
};

type Seed = [
  key: string,
  channel: Channel,
  person: number,
  status: DeliveryStatus,
  reason: ReasonCode | null,
  minutesAgo: number,
  attempts?: number,
];

/** Newest first: today and yesterday. */
const DELIVERY_SEEDS: ReadonlyArray<Seed> = [
  ['session.room-open', 'push', 11, 'delivered', null, 12],
  ['session.room-open', 'push', 1, 'delivered', null, 12],
  ['message.received', 'push', 8, 'skipped', 'turned-off-by-person', 15],
  ['session.accepted', 'inApp', 9, 'delivered', null, 20],
  ['candidate.verify-email', 'email', 2, 'delivered', null, 23],
  ['session.accepted', 'email', 11, 'delivered', null, 28],
  ['message.received', 'inApp', 3, 'delivered', null, 34],
  ['session.reminder', 'push', 12, 'skipped', 'quiet-hours', 41],
  ['session.moved', 'email', 4, 'failed', 'provider-error', 95, 3],
  ['session.moved', 'email', 13, 'failed', 'provider-error', 95, 3],
  ['session.requested', 'push', 0, 'skipped', 'no-device', 120],
  ['session.reminder', 'push', 7, 'failed', 'expired-subscription', 160, 1],
  ['candidate.password-reset', 'email', 5, 'failed', 'not-resendable', 190, 5],
  ['candidate.verify-email', 'email', 9, 'failed', 'invalid-address', 230, 1],
  ['moderation.notice', 'inApp', 6, 'delivered', null, 260],
  ['message.received', 'email', 3, 'delivered', null, 300],
  ['session.cancelled', 'push', 2, 'skipped', 'safety-only', 340],
  ['session.declined', 'inApp', 0, 'delivered', null, 380],
  ['session.reminder', 'email', 1, 'delivered', null, 420],
  ['moderation.report-reviewed', 'inApp', 12, 'delivered', null, 460],
  ['session.accepted', 'push', 4, 'delivered', null, 1500],
  ['session.reminder', 'email', 8, 'failed', 'provider-error', 1560, 5],
  ['message.received', 'push', 13, 'skipped', 'not-set-up', 1620],
  ['candidate.account-closed', 'email', 10, 'skipped', 'deletion-only', 1700],
  ['session.requested', 'email', 7, 'delivered', null, 1800],
  ['session.cancelled', 'inApp', 5, 'delivered', null, 1900],
  ['session.missed', 'email', 4, 'delivered', null, 2000],
  ['moderation.appeal-answered', 'inApp', 6, 'delivered', null, 2100],
  ['partner.request-received', 'push', 9, 'delivered', null, 2200],
  ['partner.request-accepted', 'email', 3, 'delivered', null, 2300],
  ['account.announcement', 'push', 1, 'skipped', 'quiet-hours', 2400],
];

const nameOf = (key: string): string =>
  CATALOGUE.find((entry) => entry.key === key)?.name ??
  ALWAYS_ON_EMAILS.find((entry) => entry.key === key)?.name ??
  key;

const RESENDABLE = new Set<ReasonCode>(['provider-error', 'expired-subscription']);

function refFor(key: string, index: number): { ref: Record<string, string> | null; why: string } {
  const hex = (0x41e6 + index * 0x13).toString(16);
  if (key.startsWith('session.')) {
    const verb: Record<string, string> = {
      'session.requested': 'requested',
      'session.accepted': 'booked',
      'session.declined': 'declined',
      'session.moved': 'moved',
      'session.cancelled': 'cancelled',
      'session.reminder': 'coming up',
      'session.room-open': 'room opened',
      'session.missed': 'missed',
      'session.feedback': 'ended, feedback asked',
    };
    return {
      ref: { sessionId: `ses_${hex}` },
      why: `Session SES-${hex} ${verb[key] ?? ''}`.trim(),
    };
  }
  if (key.startsWith('partner.')) {
    return { ref: { requestId: `prq_${hex}` }, why: `Partner request PRQ-${hex}` };
  }
  if (key === 'account.announcement') {
    return { ref: { announcementId: `ann_${hex}` }, why: 'An announcement to every candidate' };
  }
  if (key === 'message.received') {
    return { ref: { conversationId: `cnv_${hex}` }, why: 'A new message in a conversation' };
  }
  if (key.startsWith('moderation.')) {
    return { ref: { decisionId: `dec_${hex}` }, why: `Moderation decision DEC-${hex}` };
  }
  if (key === 'candidate.verify-email') return { ref: null, why: 'They signed up' };
  if (key === 'candidate.password-reset') return { ref: null, why: 'They asked to reset it' };
  return { ref: null, why: 'Their account changed' };
}

export function seedDeliveries(now: number): MockDelivery[] {
  return DELIVERY_SEEDS.map(
    ([key, channel, person, status, reason, minutesAgo, attempts = 1], index) => {
      const createdAt = now - minutesAgo * 60_000;
      const { ref, why } = refFor(key, index);
      const hex = (0x8e41c2 - index * 0x4b).toString(16);
      return {
        id: `0193f2c4-7a10-7c3e-9d2b-00000${hex}`,
        key,
        name: nameOf(key),
        channel,
        person,
        status,
        reason,
        attempts,
        createdAt,
        lastTriedAt: status === 'skipped' ? null : createdAt + (attempts - 1) * 2 * 60_000,
        ref,
        why,
        canSendAgain: status === 'failed' && reason !== null && RESENDABLE.has(reason),
        failsAgain: index === 9,
      };
    },
  );
}

export const personOf = (index: number) => personAt(index);

/** Active candidates an announcement goes to in the development API. */
export const MOCK_AUDIENCE = 1284;

/** Countries and exams in the development catalogue, with the share of candidates in each. */
export const MOCK_AUDIENCE_OPTIONS: AudienceOptions = {
  countries: [
    { value: 'AU', label: 'Australia' },
    { value: 'CA', label: 'Canada' },
    { value: 'IN', label: 'India' },
    { value: 'IE', label: 'Ireland' },
    { value: 'NG', label: 'Nigeria' },
    { value: 'ZA', label: 'South Africa' },
    { value: 'GB', label: 'United Kingdom' },
    { value: 'US', label: 'United States' },
  ],
  exams: [
    { value: 'exm_final_frca', label: 'Final FRCA' },
    { value: 'exm_primary_frca', label: 'Primary FRCA' },
    { value: 'exm_mrcp_1', label: 'MRCP Part 1' },
    { value: 'exm_mrcs_a', label: 'MRCS Part A' },
    { value: 'exm_plab_1', label: 'PLAB 1' },
    { value: 'exm_usmle_1', label: 'USMLE Step 1' },
    { value: 'exm_mccqe_1', label: 'MCCQE Part I' },
    { value: 'exm_amc_cat', label: 'AMC CAT' },
  ],
};

const COUNTRY_SHARE: Readonly<Record<string, number>> = {
  GB: 0.42,
  IE: 0.06,
  NG: 0.2,
  IN: 0.12,
  US: 0.08,
  CA: 0.05,
  AU: 0.04,
  ZA: 0.03,
};
const EXAM_SHARE: Readonly<Record<string, number>> = {
  exm_final_frca: 0.58,
  exm_primary_frca: 0.12,
  exm_mrcp_1: 0.16,
  exm_mrcs_a: 0.1,
  exm_plab_1: 0.18,
  exm_usmle_1: 0.11,
  exm_mccqe_1: 0.04,
  exm_amc_cat: 0.04,
};
const VERIFIED_SHARE = 0.86;

const shareOf = (values: ReadonlyArray<string>, shares: Readonly<Record<string, number>>) =>
  values.length === 0
    ? 1
    : Math.min(
        1,
        values.reduce((sum, value) => sum + (shares[value] ?? 0), 0),
      );

/** How many of the development candidates an audience reaches. */
export function mockAudienceCount(filter: AudienceFilter): number {
  const share =
    shareOf(filter.countries, COUNTRY_SHARE) *
    shareOf(filter.exams, EXAM_SHARE) *
    (filter.verifiedOnly ? VERIFIED_SHARE : 1);
  return Math.round(MOCK_AUDIENCE * share);
}

/** The audience with names, as the API returns it in the history. */
export function namedAudience(filter: AudienceFilter): AnnouncementAudience {
  const named = (values: ReadonlyArray<string>, options: ReadonlyArray<AudienceOption>) =>
    values.map((value) => ({
      value,
      label: options.find((option) => option.value === value)?.label ?? value,
    }));
  return {
    countries: named(filter.countries, MOCK_AUDIENCE_OPTIONS.countries),
    exams: named(filter.exams, MOCK_AUDIENCE_OPTIONS.exams),
    verifiedOnly: filter.verifiedOnly,
  };
}

const counts = (delivered: number, skipped: number, failed: number) => ({
  delivered,
  skipped,
  failed,
});
const NONE = counts(0, 0, 0);
const NO_COUNTS = { inApp: 0, push: NONE, email: NONE };
const EVERYONE_NAMED = namedAudience(EVERYONE);
const MINUTE_MS = 60_000;

/** Two in the future (one scheduled, one cancelled), then earlier ones, newest first. */
export function seedAnnouncements(now: number): Announcement[] {
  const at = (daysAgo: number, minutes = 0) =>
    new Date(now - daysAgo * DAY_MS + minutes * MINUTE_MS).toISOString();
  // Scheduled times sit on the hour, as an administrator would pick them.
  const onTheHour = (daysAhead: number, hour: number) => {
    const date = new Date(now + daysAhead * DAY_MS);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  return [
    {
      id: 'ann_5e12',
      title: 'Final FRCA study week',
      body: 'Join a study group this week and practise with candidates sitting the same paper.',
      push: true,
      email: true,
      status: 'scheduled',
      audience: namedAudience({
        countries: ['GB'],
        exams: ['exm_final_frca'],
        verifiedOnly: false,
      }),
      createdAt: at(0, -45),
      scheduledAt: onTheHour(2, 9),
      startedAt: null,
      sentAt: null,
      cancelledAt: null,
      createdBy: KEMI,
      cancelledBy: null,
      counts: NO_COUNTS,
    },
    {
      id: 'ann_4d90',
      title: 'Exam booking reminder',
      body: 'Booking for the spring sitting closes soon. Check the dates with your exam body.',
      push: false,
      email: true,
      status: 'cancelled',
      audience: namedAudience({ countries: ['NG'], exams: [], verifiedOnly: true }),
      createdAt: at(1),
      scheduledAt: onTheHour(1, 8),
      startedAt: null,
      sentAt: null,
      cancelledAt: at(1, 30),
      createdBy: ME,
      cancelledBy: KEMI,
      counts: NO_COUNTS,
    },
    {
      id: 'ann_3c81',
      title: 'New: study groups',
      body: 'Create a study group for your exam and invite your partners.',
      push: true,
      email: true,
      status: 'sent',
      audience: EVERYONE_NAMED,
      createdAt: at(3),
      scheduledAt: null,
      startedAt: at(3),
      sentAt: at(3, 6),
      cancelledAt: null,
      createdBy: ME,
      cancelledBy: null,
      counts: { inApp: 1261, push: counts(842, 391, 12), email: counts(1107, 148, 3) },
    },
    {
      id: 'ann_2b47',
      title: 'Planned maintenance on Sunday',
      body: 'StudiPod will be unavailable from 2:00 AM to 3:00 AM UTC this Sunday. Plan your sessions around it.',
      push: false,
      email: true,
      status: 'sent',
      audience: EVERYONE_NAMED,
      createdAt: at(12),
      scheduledAt: null,
      startedAt: at(12),
      sentAt: at(12, 4),
      cancelledAt: null,
      createdBy: KEMI,
      cancelledBy: null,
      counts: { inApp: 1198, push: NONE, email: counts(1052, 140, 6) },
    },
    {
      id: 'ann_1a09',
      title: 'Welcome to StudiPod',
      body: 'Find a study partner for your exam and book your first session today.',
      push: false,
      email: false,
      status: 'sent',
      audience: EVERYONE_NAMED,
      createdAt: at(41),
      scheduledAt: null,
      startedAt: at(41),
      sentAt: at(41, 1),
      cancelledAt: null,
      createdBy: null,
      cancelledBy: null,
      counts: { inApp: 1032, push: NONE, email: NONE },
    },
  ];
}
