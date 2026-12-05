// Plain-English lines for the dashboard's Activity log, from audit log events.
// Events that are noise on a dashboard (codes sent, failed attempts, token refreshes)
// return null and are left out; they stay in the full audit log.

import { userReference } from '../users/admin-users-present';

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
};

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
  return null;
}

/** Event names worth showing, for the database query (the rest are filtered above). */
export const ACTIVITY_ACTION_PREFIXES = ['catalogue.', 'admin.account.'] as const;
export const ACTIVITY_ACTIONS = [
  'admin.auth.sign_in.succeeded',
  'admin.auth.password.changed',
  'admin.auth.sign_out',
  ...Object.keys(USER_LINES),
] as const;
