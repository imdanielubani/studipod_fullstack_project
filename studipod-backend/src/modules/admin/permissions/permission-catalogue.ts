/**
 * Every permission the API and the admin dashboard know about.
 *
 * Keys use "<area>.<action>" and must match the `permission` values in
 * studipod-admin-dashboard/src/config/navigation.ts exactly: the dashboard
 * compares them as plain strings. Add a key here before using it on a route.
 */
export const PERMISSION_CATALOGUE = [
  { key: 'dashboard.view', description: 'See the dashboard overview' },
  { key: 'analytics.view', description: 'See analytics and reports' },
  { key: 'users.view', description: 'See candidate accounts' },
  {
    key: 'users.manage',
    description:
      'Reactivate, block and unblock candidates, show their contact details and answer deactivation requests',
  },
  { key: 'users.verify', description: 'Review and decide candidate verifications' },
  { key: 'exams.view', description: 'See examinations and the subject taxonomy' },
  { key: 'exams.import', description: 'Import examination data' },
  {
    key: 'exams.manage',
    description: 'Change the exam catalogue, professions, taxonomy and candidate requests',
  },
  { key: 'matching.view', description: 'See matching settings and outcomes' },
  {
    key: 'matching.manage',
    description:
      'Change the matching rules: score weights, ratings, Discover settings and request limits',
  },
  { key: 'bookings.view', description: 'See study sessions and bookings' },
  {
    key: 'bookings.manage',
    description:
      'Cancel sessions, reverse no-shows, clear late cancellations, resolve disputes, restrict booking and change the booking rules',
  },
  { key: 'groups.view', description: 'See study groups, their members and reports' },
  {
    key: 'groups.manage',
    description: 'Suspend, restore and delete study groups, remove members and change group admins',
  },
  { key: 'video.view', description: 'See video session records' },
  { key: 'moderation.view', description: 'See reports and moderation queues' },
  {
    key: 'moderation.manage',
    description:
      'Assign, escalate and decide reports (warn, restrict messaging, suspend, block), close them, answer appeals and open a report from Blocks',
  },
  {
    key: 'moderation.messages',
    description:
      'Read the private messages a report points at, for 30 minutes, with a reason and an emailed code',
  },
  {
    key: 'feed.view',
    description: 'See feed posts, reels, comments, photos, posting access and activity',
  },
  {
    key: 'feed.act',
    description:
      'Hide, remove and restore feed posts, reels, comments and photos and decide feed reports',
  },
  {
    key: 'feed.posting_access',
    description: 'Pause a candidate’s posting, change when a pause ends and restore posting early',
  },
  { key: 'content.view', description: 'See resources and content' },
  { key: 'content.approve', description: 'Approve or reject content' },
  {
    key: 'resources.view',
    description:
      'See every resource in the Resource library, who downloaded it, its reports and new resource alerts',
  },
  {
    key: 'resources.manage',
    description:
      'Add StudiPod team resources, edit, remove and restore any resource and resolve its reports',
  },
  { key: 'tickets.view', description: 'See support tickets' },
  { key: 'tickets.assign', description: 'Assign support tickets' },
  {
    key: 'tickets.reply',
    description:
      'Reply to candidates on support tickets, add internal notes and change a ticket’s status, priority and category',
  },
  { key: 'help.view', description: 'See help centre topics, articles and their drafts' },
  {
    key: 'help.manage',
    description:
      'Add, edit, reorder, publish, unpublish and delete help centre topics and articles',
  },
  {
    key: 'notifications.view',
    description: 'See notification wording, the delivery log and reminder rules',
  },
  {
    key: 'notifications.manage',
    description:
      'Change notification wording and reminder rules, turn messages off or on and send again',
  },
  {
    key: 'notifications.announce',
    description:
      'Send an announcement to every candidate (in-app, and push or email), with an emailed code',
  },
  { key: 'billing.view', description: 'See subscriptions and payments' },
  { key: 'plans.manage', description: 'Change plans and prices' },
  {
    key: 'billing.manage',
    description:
      'Cancel or resume subscriptions, refund payments (with an emailed code), give complimentary plans and change billing settings',
  },
  { key: 'admins.view', description: 'See administrator accounts and roles' },
  {
    key: 'admins.manage',
    description:
      'Invite administrators, change their role, suspend, reactivate and remove them, and create, edit and delete roles',
  },
  { key: 'security.view', description: 'See security settings and sign-in activity' },
  { key: 'audit.view', description: 'See the audit log' },
  { key: 'legal.view', description: 'See the legal documents, their drafts and version history' },
  {
    key: 'legal.manage',
    description:
      'Edit legal document drafts, restore old versions and publish them for every candidate, with an emailed code',
  },
  { key: 'emails.view', description: 'See email templates and email branding' },
  {
    key: 'emails.manage',
    description: 'Change email wording and branding, upload email images and send test emails',
  },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOGUE)[number]['key'];

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_CATALOGUE.map(
  (permission) => permission.key,
);

/** The role that always holds every permission in the catalogue. */
export const SUPER_ADMIN_ROLE = {
  key: 'super-admin',
  name: 'Super Admin',
  description: 'Full access, including administrator and role management.',
} as const;

/**
 * Permissions that change data or expose security-relevant information. The
 * profile shows how many of these an administrator holds.
 */
export const SENSITIVE_PERMISSION_KEYS: ReadonlySet<PermissionKey> = new Set<PermissionKey>([
  'users.manage',
  'users.verify',
  'exams.import',
  'exams.manage',
  'content.approve',
  'resources.manage',
  'billing.view',
  'plans.manage',
  'billing.manage',
  'admins.view',
  'admins.manage',
  'security.view',
  'audit.view',
  'legal.manage',
  'emails.manage',
  'matching.manage',
  'bookings.manage',
  'groups.manage',
  'moderation.manage',
  'moderation.messages',
  'feed.act',
  'feed.posting_access',
  'notifications.manage',
  'notifications.announce',
]);
