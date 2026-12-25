// Plain-English lines for the dashboard's Activity log, from audit log events.
// Events that are noise on a dashboard (codes sent, failed attempts, token refreshes)
// return null and are left out; they stay in the full audit log.

import { userReference } from '../users/admin-users-present';
import { BILLING_ACTIVITY_ACTIONS, billingLine } from './billing-activity';

type Metadata = Record<string, unknown> | null;

const text = (metadata: Metadata, key: string): string | null => {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

const CATALOGUE_THINGS: Record<string, string> = {
  exam: 'exam',
  profession: 'profession',
  level: 'education level',
  group: 'profession group',
  language: 'language',
  country: 'country',
  region: 'region',
  request: 'request',
};

const CATALOGUE_VERBS: Record<string, string> = {
  added: 'Added',
  edited: 'Edited',
  hidden: 'Hid',
  shown: 'Showed',
  deleted: 'Deleted',
  renamed: 'Renamed',
  reordered: 'Reordered',
  matched: 'Matched',
  declined: 'Declined',
};

const ACCOUNT_LINES: Record<string, string> = {
  'admin.account.profile_updated': 'Updated their profile',
  'admin.account.photo_updated': 'Changed their profile photo',
  'admin.account.photo_removed': 'Removed their profile photo',
  'admin.account.session_signed_out': 'Signed out a session',
  'admin.account.other_sessions_signed_out': 'Signed out their other sessions',
  'admin.account.sign_in_reported': 'Reported a sign-in that wasn’t them',
  'admin.auth.password.changed': 'Changed their password',
  'admin.auth.sign_out': 'Signed out',
};

const USER_LINES: Record<string, string> = {
  'admin.users.reactivated': 'Reactivated',
  'admin.users.blocked': 'Blocked',
  'admin.users.unblocked': 'Unblocked',
  'admin.users.contact_shown': 'Viewed the contact details of',
  'admin.users.deactivation_approved': 'Closed the account of',
  'admin.users.deactivation_declined': 'Declined the deactivation request of',
  'admin.users.plan_changed': 'Changed the plan of',
};

const GROUP_LINES: Record<string, string> = {
  'admin.groups.suspended': 'Suspended the study group',
  'admin.groups.restored': 'Restored the study group',
  'admin.groups.deleted': 'Deleted the study group',
  'admin.groups.member_removed': 'Removed a member from the study group',
  'admin.groups.ownership_transferred': 'Changed the study group’s admin',
};

/** "Suspended the study group Final FRCA, Sep 2027". */
function groupLine(action: string, metadata: Metadata): string | null {
  const doing = GROUP_LINES[action];
  if (!doing) return null;
  const name = text(metadata, 'name');
  return name ? `${doing} ${name}` : doing;
}

const SUPPORT_LINES: Record<string, string> = {
  'admin.support.replied': 'Replied to ticket',
  'admin.support.note_added': 'Added a note to ticket',
  'admin.support.assigned': 'Assigned ticket',
  'admin.support.unassigned': 'Unassigned ticket',
  'admin.support.status_changed': 'Changed the status of ticket',
  'admin.support.priority_changed': 'Changed the priority of ticket',
  'admin.support.topic_changed': 'Changed the category of ticket',
};

/** "Replied to ticket TCK-1042". */
function supportLine(action: string, metadata: Metadata): string | null {
  const doing = SUPPORT_LINES[action];
  if (!doing) return null;
  const reference = text(metadata, 'reference');
  return reference ? `${doing} ${reference}` : `${doing.replace(/ ticket$/, ' a ticket')}`;
}

const EMAIL_IMAGE_LINES: Record<string, string> = {
  'admin.emails.logo_updated': 'Changed the email logo',
  'admin.emails.logo_removed': 'Put back the default email logo',
  'admin.emails.banner_updated': 'Changed the email banner',
  'admin.emails.banner_removed': 'Put back the default email banner',
};

/** "Edited the email Verify email", "Changed the candidate email branding"… Test sends are left out. */
function emailLine(action: string, metadata: Metadata): string | null {
  const name = text(metadata, 'name');
  if (action === 'admin.emails.template_updated') {
    return name ? `Edited the email ${name}` : 'Edited an email';
  }
  if (action === 'admin.emails.template_reset') {
    return name ? `Reset the email ${name}` : 'Reset an email';
  }
  const audience = text(metadata, 'audience');
  const forWhom =
    audience === 'staff' ? ' for staff' : audience === 'candidate' ? ' for candidates' : '';
  if (action === 'admin.emails.branding_updated') return `Changed the email branding${forWhom}`;
  const image = EMAIL_IMAGE_LINES[action];
  return image ? `${image}${forWhom}` : null;
}

/** "Published the Terms of service (version 3)". Codes sent and wrong codes are left out. */
function legalLine(action: string, metadata: Metadata): string | null {
  const title = text(metadata, 'title');
  const name = title ? `the ${title}` : 'a legal document';
  const version = metadata?.['version'];
  const numbered = typeof version === 'number' ? ` (version ${version})` : '';
  switch (action) {
    case 'admin.legal.draft_saved':
      return `Edited the draft of ${name}`;
    case 'admin.legal.published':
      return `Published ${name}${numbered}`;
    case 'admin.legal.restored':
      return typeof version === 'number'
        ? `Restored version ${version} of ${name} into the draft`
        : `Restored an earlier version of ${name} into the draft`;
    default:
      return null;
  }
}

/** "Published the help article Cancel or reschedule (version 2)", "Added the help topic Exams". */
function helpLine(action: string, metadata: Metadata): string | null {
  const title = text(metadata, 'title');
  const article = title ? `the help article ${title}` : 'a help article';
  const topic = title ? `the help topic ${title}` : 'a help topic';
  const version = metadata?.['version'];
  switch (action) {
    case 'admin.help.topic_created':
      return `Added ${topic}`;
    case 'admin.help.topic_updated':
      return metadata?.['visible'] === false
        ? `Hid ${topic}`
        : metadata?.['visible'] === true
          ? `Showed ${topic}`
          : `Edited ${topic}`;
    case 'admin.help.topic_deleted':
      return `Deleted ${topic}`;
    case 'admin.help.topics_reordered':
      return 'Reordered the help topics';
    case 'admin.help.articles_reordered':
      return title ? `Reordered the articles in ${title}` : 'Reordered help articles';
    case 'admin.help.article_created':
      return `Added ${article}`;
    case 'admin.help.article_updated':
      return `Changed the settings of ${article}`;
    case 'admin.help.article_deleted':
      return `Deleted ${article}`;
    case 'admin.help.draft_saved':
      return `Edited the draft of ${article}`;
    case 'admin.help.published':
      return typeof version === 'number'
        ? `Published ${article} (version ${version})`
        : `Published ${article}`;
    case 'admin.help.unpublished':
      return `Unpublished ${article}`;
    case 'admin.help.restored':
      return typeof version === 'number'
        ? `Restored version ${version} of ${article} into the draft`
        : `Restored an earlier version of ${article} into the draft`;
    default:
      return null;
  }
}

export const HELP_ACTIVITY_ACTIONS = [
  'admin.help.topic_created',
  'admin.help.topic_updated',
  'admin.help.topic_deleted',
  'admin.help.topics_reordered',
  'admin.help.articles_reordered',
  'admin.help.article_created',
  'admin.help.article_updated',
  'admin.help.article_deleted',
  'admin.help.draft_saved',
  'admin.help.published',
  'admin.help.unpublished',
  'admin.help.restored',
] as const;

/** "Blocked usr_2f81c0aa": candidates are named by reference, never by contact details. */
function userLine(action: string, metadata: Metadata): string | null {
  const doing = USER_LINES[action];
  if (!doing) return null;
  const userId = text(metadata, 'userId');
  return userId ? `${doing} ${userReference(userId)}` : `${doing} a candidate`;
}

function catalogueLine(action: string, metadata: Metadata): string | null {
  const [, thing, verb] = action.split('.');
  if (!thing || !verb) return null;
  if (thing === 'import' && verb === 'completed') {
    const file = text(metadata, 'fileName');
    return file ? `Imported ${file}` : 'Imported a CSV file';
  }
  const noun = CATALOGUE_THINGS[thing];
  const doing = CATALOGUE_VERBS[verb];
  if (!noun || !doing) return null;
  if (thing === 'level' && verb === 'reordered') return 'Reordered education levels';
  const name =
    text(metadata, 'name') ??
    text(metadata, 'code') ??
    text(metadata, `${thing}Id`) ??
    text(metadata, 'countryCode');
  return name ? `${doing} ${noun} ${name}` : `${doing} a ${noun}`;
}

const BOOKING_LINES: Record<string, string> = {
  'admin.bookings.settings_updated': 'Changed the booking rules',
  'admin.bookings.session_cancelled': 'Cancelled a study session',
  'admin.bookings.no_show_reversed': 'Reversed a no-show',
  'admin.bookings.late_cancellation_cleared': 'Cleared a late cancellation',
  'admin.bookings.dispute_resolved': 'Resolved a no-show dispute',
  'admin.bookings.restriction_added': 'Restricted a candidate from booking',
  'admin.bookings.restriction_lifted': 'Lifted a booking restriction',
};

const DECISION_LINES: Record<string, string> = {
  dismiss: 'Dismissed report',
  warn: 'Warned a candidate on report',
  restrict: 'Restricted messaging on report',
  suspend: 'Suspended a candidate on report',
  block: 'Blocked a candidate on report',
};

const MODERATION_LINES: Record<string, string> = {
  'admin.moderation.assigned': 'Assigned report',
  'admin.moderation.escalated': 'Escalated report',
  'admin.moderation.sent_back': 'Sent back report',
  'admin.moderation.decided': 'Decided report',
  'admin.moderation.closed': 'Closed report',
  'admin.moderation.messages_opened': 'Opened the reported messages on',
  'admin.moderation.appeal_answered': 'Answered an appeal on',
  'admin.moderation.report_opened': 'Opened report',
};

function moderationLine(action: string, metadata: Metadata): string | null {
  const base = MODERATION_LINES[action];
  if (!base) return null;
  const kind = text(metadata, 'kind');
  const line =
    action === 'admin.moderation.decided' && kind ? (DECISION_LINES[kind] ?? base) : base;
  const reference = text(metadata, 'case');
  if (reference) return `${line} ${reference}`;
  return line.endsWith(' on') ? `${line} a report` : line.replace(/ report$/, ' a report');
}

/** "Signed in from Lagos, NG", "Added exam MRCEM Primary"… or null to leave the event out. */
export function describeActivity(
  action: string,
  metadata: Metadata,
  location: string | null,
): string | null {
  if (action === 'admin.auth.sign_in.succeeded') {
    return location ? `Signed in from ${location}` : 'Signed in';
  }
  const account = ACCOUNT_LINES[action];
  if (account) return account;
  if (action.startsWith('catalogue.')) return catalogueLine(action, metadata);
  if (action.startsWith('admin.users.')) return userLine(action, metadata);
  if (action.startsWith('admin.emails.')) return emailLine(action, metadata);
  if (action.startsWith('admin.legal.')) return legalLine(action, metadata);
  if (action.startsWith('admin.help.')) return helpLine(action, metadata);
  if (action === 'admin.matching.settings_updated') return 'Changed the matching rules';
  const booking = BOOKING_LINES[action];
  if (booking) return booking;
  if (action.startsWith('admin.moderation.')) return moderationLine(action, metadata);
  if (action.startsWith('admin.groups.')) return groupLine(action, metadata);
  if (action.startsWith('admin.support.')) return supportLine(action, metadata);
  if (action.startsWith('admin.billing.')) return billingLine(action, metadata);
  return null;
}

/** Event names worth showing, for the database query (the rest are filtered above). */
export const ACTIVITY_ACTION_PREFIXES = ['catalogue.', 'admin.account.'] as const;
export const ACTIVITY_ACTIONS = [
  'admin.auth.sign_in.succeeded',
  'admin.auth.password.changed',
  'admin.auth.sign_out',
  ...Object.keys(USER_LINES),
  'admin.emails.template_updated',
  'admin.emails.template_reset',
  'admin.emails.branding_updated',
  ...Object.keys(EMAIL_IMAGE_LINES),
  'admin.legal.draft_saved',
  'admin.legal.published',
  'admin.legal.restored',
  ...HELP_ACTIVITY_ACTIONS,
  'admin.matching.settings_updated',
  ...Object.keys(BOOKING_LINES),
  ...Object.keys(MODERATION_LINES),
  ...Object.keys(GROUP_LINES),
  ...Object.keys(SUPPORT_LINES),
  ...BILLING_ACTIVITY_ACTIONS,
] as const;
