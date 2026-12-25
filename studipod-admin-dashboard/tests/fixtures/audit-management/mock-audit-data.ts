import type {
  AuditAdministrator,
  AuditDetail,
  AuditTarget,
} from '@/features/audit-management/api/contract';

/** Test data for the audit log. */

const person = (id: string, fullName: string, email: string): AuditAdministrator => ({
  id,
  fullName,
  initials: fullName
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase(),
  email,
  photoUrl: null,
});

export const AUDIT_ADMINISTRATORS = {
  daniel: person(
    '0193a0b4-0000-7000-8000-000000000001',
    'Daniel Ubani',
    'daniel.ubani@studipod.com',
  ),
  amaka: person(
    '0193a0b4-0000-7000-8000-000000000002',
    'Amaka Okafor',
    'amaka.okafor@studipod.com',
  ),
  tunde: person(
    '0193a0b4-0000-7000-8000-000000000003',
    'Tunde Bakare',
    'tunde.bakare@studipod.com',
  ),
  grace: person(
    '0193a0b4-0000-7000-8000-000000000004',
    'Grace Adeyemi',
    'grace.adeyemi@studipod.com',
  ),
  ifeoma: person(
    '0193a0b4-0000-7000-8000-000000000005',
    'Ifeoma Nwosu',
    'ifeoma.nwosu@studipod.com',
  ),
} as const;

export const AREA_LABELS: Record<string, string> = {
  auth: 'Sign-in',
  account: 'Own account',
  team: 'Administrators and roles',
  users: 'Users',
  catalogue: 'Examinations',
  matching: 'Matching',
  bookings: 'Bookings',
  groups: 'Study groups',
  moderation: 'Moderation',
  feed: 'Feed',
  resources: 'Resource library',
  billing: 'Billing',
  notifications: 'Notifications',
  emails: 'Emails',
  legal: 'Legal documents',
  support: 'Support',
  audit: 'Audit log',
  other: 'Other',
};

export const TARGET_LABELS: Record<string, string> = {
  user: 'Candidate',
  group: 'Study group',
  case: 'Report',
  administrator: 'Administrator',
  role: 'Role',
  session: 'Study session',
  ticket: 'Support ticket',
  announcement: 'Announcement',
  legal_document: 'Legal document',
  help_article: 'Help article',
  resource: 'Resource',
};

type Template = {
  action: string;
  area: string;
  summary: string;
  outcome?: 'success' | 'failure';
  target?: AuditTarget;
  metadata?: Record<string, unknown>;
  /** No administrator (an unknown email tried to sign in). */
  anonymous?: string;
};

const uuid = (n: number) => `0193b1c2-${String(n).padStart(4, '0')}-7000-8000-00000000abcd`;

const user = (n: number): AuditTarget => ({
  type: 'user',
  id: uuid(n),
  label: `usr_${(0x2f81c0aa + n).toString(16)}`,
  href: `/users/${uuid(n)}`,
});

const TEMPLATES: ReadonlyArray<Template> = [
  { action: 'admin.auth.sign_in.succeeded', area: 'auth', summary: 'Signed in from Lagos, NG' },
  {
    action: 'admin.users.blocked',
    area: 'users',
    summary: 'Blocked usr_2f81c0ab',
    target: user(1),
    metadata: { userId: uuid(1), category: 'harassment', reason: 'Repeated abusive messages.' },
  },
  {
    action: 'admin.auth.sign_in.failed',
    area: 'auth',
    summary: 'Sign-in failed: wrong password',
    outcome: 'failure',
    metadata: { reason: 'INVALID_PASSWORD', attempt: 2 },
  },
  {
    action: 'catalogue.exam.added',
    area: 'catalogue',
    summary: 'Added exam MRCEM Primary',
    metadata: { examId: 'gb-mrcem-primary', name: 'MRCEM Primary' },
  },
  {
    action: 'admin.groups.suspended',
    area: 'groups',
    summary: 'Suspended the study group Final FRCA, Sep 2027',
    target: {
      type: 'group',
      id: uuid(40),
      label: 'Final FRCA, Sep 2027',
      href: `/groups/${uuid(40)}`,
    },
    metadata: { groupId: uuid(40), name: 'Final FRCA, Sep 2027', reason: 'Spam in the chat.' },
  },
  {
    action: 'admin.moderation.decided',
    area: 'moderation',
    summary: 'Warned a candidate on report RPT-1042',
    target: { type: 'case', id: uuid(50), label: 'RPT-1042', href: `/moderation/${uuid(50)}` },
    metadata: { caseId: uuid(50), case: 'RPT-1042', kind: 'warn' },
  },
  {
    action: 'admin.feed.changed',
    area: 'feed',
    summary: 'Hid post POST-318',
    metadata: { item: 'POST-318', action: 'Hid post' },
  },
  {
    action: 'admin.users.code_sent',
    area: 'users',
    summary: 'Confirmation code sent',
    metadata: { purpose: 'BLOCK', code: '[hidden]' },
  },
  {
    action: 'admin.team.role_changed',
    area: 'team',
    summary: 'Changed the role of Ifeoma Nwosu to Feed Moderator',
    target: {
      type: 'administrator',
      id: AUDIT_ADMINISTRATORS.ifeoma.id,
      label: 'Ifeoma Nwosu',
      href: `/administrators/${AUDIT_ADMINISTRATORS.ifeoma.id}`,
    },
    metadata: {
      targetAdministratorId: AUDIT_ADMINISTRATORS.ifeoma.id,
      from: ['Moderator'],
      to: ['Feed Moderator'],
      reason: 'Moving to the Feed team.',
    },
  },
  {
    action: 'admin.bookings.session_cancelled',
    area: 'bookings',
    summary: 'Cancelled a study session',
    target: { type: 'session', id: uuid(60), label: 'SES-2207', href: `/bookings/${uuid(60)}` },
    metadata: { sessionId: uuid(60), reason: 'Both candidates asked us to.' },
  },
  {
    action: 'admin.notifications.announcement_sent',
    area: 'notifications',
    summary: 'Sent the announcement “Exam day tips”',
    target: {
      type: 'announcement',
      id: uuid(70),
      label: 'Exam day tips',
      href: '/notifications/announcements',
    },
    metadata: { announcementId: uuid(70), audience: { exams: ['PLAB 1'], count: 412 } },
  },
  {
    action: 'admin.emails.template_updated',
    area: 'emails',
    summary: 'Edited the email Verify email',
    metadata: { key: 'candidate.verify-email', name: 'Verify email' },
  },
  {
    action: 'admin.matching.settings_updated',
    area: 'matching',
    summary: 'Changed the matching rules',
    metadata: { changed: ['examWeight', 'timezoneWeight'] },
  },
  {
    action: 'admin.auth.sign_in.denied',
    area: 'auth',
    summary: 'Sign-in refused: not a staff address',
    outcome: 'failure',
    anonymous: 'someone@gmail.com',
    metadata: { reason: 'NOT_STAFF' },
  },
  {
    action: 'admin.audit.exported',
    area: 'audit',
    summary: 'Exported the audit log',
    metadata: { rows: 120, filters: { area: 'users' } },
  },
];

const ROTATION = [
  AUDIT_ADMINISTRATORS.daniel,
  AUDIT_ADMINISTRATORS.amaka,
  AUDIT_ADMINISTRATORS.tunde,
  AUDIT_ADMINISTRATORS.grace,
  AUDIT_ADMINISTRATORS.ifeoma,
];

const PLACES = [
  { location: 'Lagos, NG', ip: '102.89.34.12', device: 'Chrome on Windows' },
  { location: 'Abuja, NG', ip: '105.112.7.201', device: 'Safari on iPhone' },
  { location: 'London, GB', ip: '81.2.69.160', device: 'Edge on Windows' },
  { location: 'Manchester, GB', ip: '86.12.44.9', device: 'Chrome on macOS' },
];

const USER_AGENTS: Record<string, string> = {
  'Chrome on Windows':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'Safari on iPhone':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Edge on Windows':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
  'Chrome on macOS':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

const EVENT_COUNT = 64;
const MINUTES_APART = 95;

/** About 64 events over the last few days, newest first. */
export function seedAuditEvents(now = Date.now()): AuditDetail[] {
  return Array.from({ length: EVENT_COUNT }, (_, index) => {
    const template = TEMPLATES[index % TEMPLATES.length] as Template;
    const administrator = template.anonymous ? null : (ROTATION[index % ROTATION.length] ?? null);
    const place = PLACES[index % PLACES.length] as (typeof PLACES)[number];
    const id = `0193c3d4-${String(index + 1).padStart(4, '0')}-7000-8000-0000000000ee`;
    return {
      id,
      createdAt: new Date(now - index * MINUTES_APART * 60_000).toISOString(),
      action: template.action,
      area: template.area,
      areaLabel: AREA_LABELS[template.area] ?? 'Other',
      summary: template.summary,
      outcome: template.outcome ?? 'success',
      administrator,
      email: template.anonymous ?? administrator?.email ?? null,
      target: template.target ?? null,
      ipAddress: place.ip,
      location: place.location,
      device: place.device,
      userAgent: USER_AGENTS[place.device] ?? null,
      requestId: `req_${(0x5a1b00 + index).toString(16)}`,
      metadata: template.metadata ?? null,
    };
  });
}
