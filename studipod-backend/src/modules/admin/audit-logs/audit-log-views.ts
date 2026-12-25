// Plain-words views of audit log events for Admin & Security › Audit log: the area an
// event belongs to, a one-line summary, what it was about (with a console link) and the
// stored details with anything secret hidden.

import { describeActivity } from '../dashboard/activity-descriptions';
import { userReference } from '../users/admin-users-present';

export type Metadata = Record<string, unknown> | null;

/** Areas of the console, matched on the start of the event name. "other" is everything else. */
export const AUDIT_AREAS = [
  { key: 'auth', label: 'Sign-in', prefixes: ['admin.auth.'] },
  { key: 'account', label: 'Own account', prefixes: ['admin.account.'] },
  { key: 'team', label: 'Admin users and roles', prefixes: ['admin.team.'] },
  { key: 'users', label: 'Users', prefixes: ['admin.users.'] },
  { key: 'catalogue', label: 'Examinations', prefixes: ['catalogue.', 'admin.catalogue.'] },
  { key: 'matching', label: 'Matching', prefixes: ['admin.matching.'] },
  { key: 'bookings', label: 'Bookings', prefixes: ['admin.bookings.'] },
  { key: 'groups', label: 'Study groups', prefixes: ['admin.groups.'] },
  { key: 'moderation', label: 'Moderation', prefixes: ['admin.moderation.'] },
  { key: 'feed', label: 'Feed', prefixes: ['admin.feed.'] },
  { key: 'resources', label: 'Resource library', prefixes: ['admin.resources.'] },
  { key: 'billing', label: 'Billing', prefixes: ['admin.billing.'] },
  { key: 'notifications', label: 'Notifications', prefixes: ['admin.notifications.'] },
  { key: 'emails', label: 'Emails', prefixes: ['admin.emails.'] },
  { key: 'legal', label: 'Legal documents', prefixes: ['admin.legal.'] },
  { key: 'support', label: 'Support', prefixes: ['admin.support.', 'support.', 'admin.help.'] },
  { key: 'audit', label: 'Audit log', prefixes: ['admin.audit.'] },
  { key: 'other', label: 'Other', prefixes: [] },
] as const;

export type AuditArea = (typeof AUDIT_AREAS)[number]['key'];
export const AUDIT_AREA_KEYS = AUDIT_AREAS.map((area) => area.key) as readonly AuditArea[];

/** Every prefix that belongs to a named area (for the "other" filter). */
export const KNOWN_AREA_PREFIXES: readonly string[] = AUDIT_AREAS.flatMap((area) => [
  ...area.prefixes,
]);

export function areaOf(action: string): (typeof AUDIT_AREAS)[number] {
  return (
    AUDIT_AREAS.find((area) => area.prefixes.some((prefix: string) => action.startsWith(prefix))) ??
    AUDIT_AREAS[AUDIT_AREAS.length - 1]!
  );
}

/** What an event can be about, the metadata keys naming it and its console page. */
export const AUDIT_TARGETS = [
  {
    key: 'administrator',
    label: 'Administrator',
    metadataKeys: ['targetAdministratorId'],
    href: (id: string) => `/administrators/${id}`,
  },
  {
    key: 'role',
    label: 'Role',
    metadataKeys: ['roleId'],
    href: (id: string) => `/roles-permissions/${id}`,
  },
  {
    key: 'user',
    label: 'Candidate',
    metadataKeys: ['userId', 'personId'],
    href: (id: string) => `/users/${id}`,
  },
  {
    key: 'group',
    label: 'Study group',
    metadataKeys: ['groupId'],
    href: (id: string) => `/groups/${id}`,
  },
  {
    key: 'case',
    label: 'Moderation report',
    metadataKeys: ['caseId'],
    href: (id: string) => `/moderation/${id}`,
  },
  {
    key: 'ticket',
    label: 'Support ticket',
    metadataKeys: ['ticketId'],
    href: (id: string) => `/support/${id}`,
  },
  {
    key: 'session',
    label: 'Study session',
    metadataKeys: ['sessionId'],
    href: (id: string) => `/bookings/${id}`,
  },
  {
    key: 'legal_document',
    label: 'Legal document',
    metadataKeys: ['documentKey'],
    href: (id: string) => `/legal/${id}`,
  },
  {
    key: 'help_article',
    label: 'Help article',
    metadataKeys: ['helpArticleId'],
    href: (id: string) => `/support/help-centre/articles/${id}`,
  },
  {
    key: 'resource',
    label: 'Resource',
    metadataKeys: ['resourceId'],
    href: (id: string) => `/resources/${id}`,
  },
  {
    key: 'announcement',
    label: 'Announcement',
    metadataKeys: ['announcementId'],
    href: () => '/notifications/announcements',
  },
] as const;

export type AuditTargetType = (typeof AUDIT_TARGETS)[number]['key'];
export const AUDIT_TARGET_KEYS = AUDIT_TARGETS.map((t) => t.key) as readonly AuditTargetType[];

/** "sessionId" names a study session only on Bookings events (sign-in events use it too). */
export const SESSION_TARGET_PREFIX = 'admin.bookings.';

export interface AuditTargetView {
  readonly type: string;
  readonly id: string;
  readonly label: string;
  readonly href: string | null;
}

const text = (metadata: Metadata, key: string): string | null => {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

function targetLabel(type: AuditTargetType, id: string, metadata: Metadata): string {
  switch (type) {
    case 'user':
      return userReference(id);
    case 'administrator':
      return text(metadata, 'name') ?? 'Administrator';
    case 'role':
      return text(metadata, 'roleName') ?? 'Role';
    case 'group':
      return text(metadata, 'name') ?? 'Study group';
    case 'case':
      return text(metadata, 'case') ?? 'Moderation report';
    case 'ticket':
      return text(metadata, 'ticketNumber') ?? text(metadata, 'reference') ?? 'Support ticket';
    case 'announcement':
      return text(metadata, 'title') ?? 'Announcement';
    case 'legal_document':
      return text(metadata, 'title') ?? 'Legal document';
    case 'help_article':
      return text(metadata, 'title') ?? 'Help article';
    case 'resource':
      return text(metadata, 'title') ?? 'Resource';
    default:
      return 'Study session';
  }
}

/** The thing an event is about, or null. Feed items are named by number only (no page id). */
export function targetOf(action: string, metadata: Metadata): AuditTargetView | null {
  for (const target of AUDIT_TARGETS) {
    if (target.key === 'session' && !action.startsWith(SESSION_TARGET_PREFIX)) continue;
    const id = target.metadataKeys.map((key) => text(metadata, key)).find(Boolean);
    if (id) {
      return {
        type: target.key,
        id,
        label: targetLabel(target.key, id, metadata),
        href: target.href(id),
      };
    }
  }
  const item = text(metadata, 'item');
  if (action.startsWith('admin.feed.') && item) {
    return { type: 'feed_item', id: item, label: item, href: null };
  }
  return null;
}

const AUTH_LINES: Record<string, string> = {
  'admin.auth.sign_in.failed': 'Sign-in failed: wrong email or password',
  'admin.auth.sign_in.locked': 'Sign-in locked after too many tries',
  'admin.auth.sign_in.denied': 'Sign-in refused: no console access',
  'admin.auth.sign_in.code_sent': 'Sign-in code sent',
  'admin.auth.sign_in.code_resent': 'Sign-in code sent again',
  'admin.auth.sign_in.code_failed': 'Wrong sign-in code entered',
  'admin.auth.sign_in.challenge_rejected': 'Sign-in step refused',
  'admin.auth.sign_in.challenge_limited': 'Too many sign-in codes asked for',
  'admin.auth.refresh.token_reuse': 'Session ended: a copied sign-in token was used',
  'admin.auth.password.reset_requested': 'Asked for a password reset link',
  'admin.auth.password.rejected': 'New password refused by the password rules',
  'admin.auth.password.setup_link_issued': 'Password setup link sent',
  'admin.auth.password.change_failed': 'Password change failed',
  'admin.auth.access.requested': 'Asked a Super Admin for console access',
  'admin.emails.test_sent': 'Sent a test email',
  'admin.audit.exported': 'Exported the audit log',
};

/** Admin users and Roles & permissions. `name` is the administrator's full name. */
function teamLine(action: string, metadata: Metadata): string | null {
  const name = text(metadata, 'name') ?? 'an administrator';
  const role = text(metadata, 'roleName') ?? 'a role';
  switch (action) {
    case 'admin.team.invited':
      return `Invited ${name} as ${role}`;
    case 'admin.team.invitation_resent':
      return `Sent ${name} a new invitation`;
    case 'admin.team.invitation_revoked':
      return `Withdrew the invitation for ${name}`;
    case 'admin.team.invitation_accepted':
      return 'Accepted their invitation and set a password';
    case 'admin.team.role_changed':
      return `Changed the role of ${name} to ${role}`;
    case 'admin.team.suspended':
      return `Suspended ${name}`;
    case 'admin.team.reactivated':
      return `Reactivated ${name}`;
    case 'admin.team.removed':
      return `Removed ${name}`;
    case 'admin.team.role_created':
      return `Created the role ${role}`;
    case 'admin.team.role_updated':
      return `Edited the role ${role}`;
    case 'admin.team.role_deleted':
      return `Deleted the role ${role}`;
    default:
      return null;
  }
}

/** "admin.feed.posting_paused" becomes "Posting paused". */
function fallbackLine(action: string): string {
  const parts = action.split('.');
  const last = parts.at(-1) ?? action;
  const words = last.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** One line in plain words for any event, including those the dashboard leaves out. */
export function summarise(action: string, metadata: Metadata, location: string | null): string {
  if (action.endsWith('.code_sent')) return 'Confirmation code sent';
  if (action.endsWith('.code_failed')) return 'Wrong confirmation code entered';
  const fixed = AUTH_LINES[action];
  if (fixed) return fixed;
  if (action.startsWith('admin.team.')) {
    const line = teamLine(action, metadata);
    if (line) return line;
  }
  if (action === 'admin.feed.changed' || action === 'admin.feed.decided') {
    const doing = text(metadata, 'action');
    const item = text(metadata, 'item');
    if (doing) return item ? `${doing} ${item}` : doing;
  }
  return describeActivity(action, metadata, location) ?? fallbackLine(action);
}

/** Keys whose values are never shown, even if a future event stores one by mistake. */
const SECRET_KEY =
  /(^|_)(code|otp|pin)$|token|password|secret|digest|hash|cookie|authorization|apikey|api_key/i;

export const HIDDEN = '[hidden]';

/** A copy of stored details with secrets replaced by "[hidden]", at any depth. */
export function redact(value: unknown, key = ''): unknown {
  if (key && SECRET_KEY.test(key)) return HIDDEN;
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, redact(v, k)]),
    );
  }
  return value;
}

export function asMetadata(value: unknown): Metadata {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
