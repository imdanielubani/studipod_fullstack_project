import type { PermissionGroup } from '@/features/role-management/api/contract';

import type { AdministratorStatus } from '@/features/administrator-management/api/contract';

/**
 * Seed data for the development-only team APIs (administrators and roles). Mirrors the
 * backend permission catalogue, grouped by console module.
 */

type CatalogueEntry = readonly [key: string, description: string, sensitive?: true];

const GROUPS: ReadonlyArray<{
  key: string;
  label: string;
  entries: ReadonlyArray<CatalogueEntry>;
}> = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    entries: [['dashboard.view', 'See the dashboard overview']],
  },
  {
    key: 'analytics',
    label: 'Analytics',
    entries: [['analytics.view', 'See analytics and reports']],
  },
  {
    key: 'users',
    label: 'Users',
    entries: [
      ['users.view', 'See candidate accounts'],
      [
        'users.manage',
        'Reactivate, block and unblock candidates, show their contact details and answer deactivation requests',
        true,
      ],
      ['users.verify', 'Review and decide candidate verifications', true],
    ],
  },
  {
    key: 'exams',
    label: 'Examinations',
    entries: [
      ['exams.view', 'See examinations and the subject taxonomy'],
      ['exams.import', 'Import examination data', true],
      [
        'exams.manage',
        'Change the exam catalogue, professions, taxonomy and candidate requests',
        true,
      ],
    ],
  },
  {
    key: 'matching',
    label: 'Matching',
    entries: [
      ['matching.view', 'See matching settings and outcomes'],
      ['matching.manage', 'Change the matching rules', true],
    ],
  },
  {
    key: 'bookings',
    label: 'Bookings',
    entries: [
      ['bookings.view', 'See study sessions and bookings'],
      ['bookings.manage', 'Cancel sessions, resolve disputes and change the booking rules', true],
    ],
  },
  {
    key: 'groups',
    label: 'Study groups',
    entries: [
      ['groups.view', 'See study groups, their members and reports'],
      ['groups.manage', 'Suspend, restore and delete study groups and change group admins', true],
    ],
  },
  {
    key: 'moderation',
    label: 'Moderation',
    entries: [
      ['moderation.view', 'See reports and moderation queues'],
      ['moderation.manage', 'Assign, escalate and decide reports and answer appeals', true],
      ['moderation.messages', 'Read the private messages a report points at', true],
    ],
  },
  {
    key: 'feed',
    label: 'Feed',
    entries: [
      ['feed.view', 'See feed posts, reels, comments, photos, posting access and activity'],
      ['feed.act', 'Hide, remove and restore feed items and decide feed reports', true],
      ['feed.posting_access', 'Pause a candidate’s posting and restore it early', true],
    ],
  },
  {
    key: 'support',
    label: 'Support',
    entries: [
      ['tickets.view', 'See support tickets'],
      ['tickets.assign', 'Assign support tickets'],
      ['help.view', 'See help centre topics, articles and their drafts'],
      ['help.manage', 'Add, edit, publish and delete help centre articles'],
    ],
  },
  {
    key: 'notifications',
    label: 'Notifications',
    entries: [
      ['notifications.view', 'See notification wording, the delivery log and reminder rules'],
      ['notifications.manage', 'Change notification wording and reminder rules', true],
      ['notifications.announce', 'Send an announcement to every candidate', true],
    ],
  },
  {
    key: 'admin',
    label: 'Admin & Security',
    entries: [
      ['admins.view', 'See administrator accounts and roles', true],
      [
        'admins.manage',
        'Invite, suspend and remove administrators, change their roles and edit roles',
        true,
      ],
      ['security.view', 'See security settings and sign-in activity', true],
      ['audit.view', 'See the audit log', true],
    ],
  },
  {
    key: 'emails',
    label: 'Emails',
    entries: [
      ['emails.view', 'See email templates and email branding'],
      ['emails.manage', 'Change email wording and branding and send test emails', true],
    ],
  },
];

export const MOCK_CATALOGUE: ReadonlyArray<PermissionGroup> = GROUPS.map((group) => ({
  key: group.key,
  label: group.label,
  permissions: group.entries.map(([key, description, sensitive]) => ({
    key,
    description,
    sensitive: sensitive === true,
  })),
}));

export const ALL_PERMISSIONS: ReadonlyArray<string> = MOCK_CATALOGUE.flatMap((group) =>
  group.permissions.map((permission) => permission.key),
);

export const SENSITIVE_PERMISSIONS: ReadonlySet<string> = new Set(
  MOCK_CATALOGUE.flatMap((group) => group.permissions.filter((p) => p.sensitive).map((p) => p.key)),
);

export type MockRole = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  updatedAt: string;
};

export type MockAdministrator = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string | null;
  status: AdministratorStatus;
  roleIds: string[];
  inviteExpiresAt: string | null;
  invitedById: string | null;
  suspendedAt: string | null;
  suspendedReason: string | null;
  accessRequested: boolean;
  lastSignInAt: string | null;
  lastActiveAt: string | null;
  createdAt: string;
};

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString();

export const SUPER_ADMIN_ROLE_ID = 'role-super-admin';
/** The signed-in administrator in the mock (a Super Admin). */
export const ME_ID = 'adm-daniel';

export function seedRoles(): MockRole[] {
  return [
    {
      id: SUPER_ADMIN_ROLE_ID,
      key: 'super-admin',
      name: 'Super Admin',
      description: 'Full access, including administrator and role management.',
      isSystem: true,
      permissions: [...ALL_PERMISSIONS],
      updatedAt: ago(30 * DAY_MS),
    },
    {
      id: 'role-moderator',
      key: 'moderator',
      name: 'Moderator',
      description: 'Handles reports, blocks and the feed.',
      isSystem: false,
      permissions: [
        'dashboard.view',
        'users.view',
        'moderation.view',
        'moderation.manage',
        'feed.view',
        'feed.act',
      ],
      updatedAt: ago(9 * DAY_MS),
    },
    {
      id: 'role-feed-moderator',
      key: 'feed-moderator',
      name: 'Feed Moderator',
      description: 'Looks after posts, reels, comments and photos.',
      isSystem: false,
      permissions: ['dashboard.view', 'users.view', 'feed.view', 'feed.act', 'feed.posting_access'],
      updatedAt: ago(2 * DAY_MS),
    },
    {
      id: 'role-support-agent',
      key: 'support-agent',
      name: 'Support Agent',
      description: 'Answers support tickets.',
      isSystem: false,
      permissions: ['dashboard.view', 'users.view', 'tickets.view'],
      updatedAt: ago(14 * DAY_MS),
    },
    {
      id: 'role-content-editor',
      key: 'content-editor',
      name: 'Content Editor',
      description: null,
      isSystem: false,
      permissions: ['dashboard.view', 'exams.view', 'exams.manage'],
      updatedAt: ago(40 * DAY_MS),
    },
  ];
}

function person(
  id: string,
  firstName: string,
  lastName: string,
  rest: Partial<MockAdministrator>,
): MockAdministrator {
  return {
    id,
    firstName,
    lastName,
    email: `${firstName}.${lastName}@studipod.com`.toLowerCase().replace(/\s+/g, ''),
    jobTitle: null,
    status: 'active',
    roleIds: [],
    inviteExpiresAt: null,
    invitedById: ME_ID,
    suspendedAt: null,
    suspendedReason: null,
    accessRequested: false,
    lastSignInAt: ago(2 * HOUR_MS),
    lastActiveAt: ago(HOUR_MS),
    createdAt: ago(60 * DAY_MS),
    ...rest,
  };
}

export function seedAdministrators(): MockAdministrator[] {
  return [
    person(ME_ID, 'Daniel', 'Ubani', {
      jobTitle: 'Head of Operations',
      roleIds: [SUPER_ADMIN_ROLE_ID],
      invitedById: null,
      createdAt: ago(120 * DAY_MS),
      lastActiveAt: ago(5 * 60_000),
    }),
    person('adm-amara', 'Amara', 'Okafor', {
      jobTitle: 'Platform Lead',
      roleIds: [SUPER_ADMIN_ROLE_ID],
      createdAt: ago(100 * DAY_MS),
    }),
    person('adm-tunde', 'Tunde', 'Bakare', {
      jobTitle: 'Trust and Safety Specialist',
      roleIds: ['role-moderator'],
      createdAt: ago(80 * DAY_MS),
    }),
    person('adm-ngozi', 'Ngozi', 'Eze', {
      jobTitle: 'Community Manager',
      roleIds: ['role-feed-moderator'],
      createdAt: ago(45 * DAY_MS),
    }),
    person('adm-chidi', 'Chidi', 'Nwosu', {
      jobTitle: 'Support Specialist',
      roleIds: ['role-support-agent'],
      createdAt: ago(30 * DAY_MS),
    }),
    person('adm-fatima', 'Fatima', 'Bello', {
      jobTitle: 'Support Specialist',
      status: 'suspended',
      roleIds: ['role-support-agent'],
      suspendedAt: ago(3 * DAY_MS),
      suspendedReason: 'On extended leave until March.',
      createdAt: ago(70 * DAY_MS),
    }),
    person('adm-kemi', 'Kemi', 'Adeyemi', {
      status: 'invited',
      roleIds: ['role-content-editor'],
      inviteExpiresAt: ahead(48 * HOUR_MS),
      lastSignInAt: null,
      lastActiveAt: null,
      createdAt: ago(DAY_MS),
    }),
    person('adm-ibrahim', 'Ibrahim', 'Musa', {
      status: 'invited',
      roleIds: ['role-moderator'],
      inviteExpiresAt: ago(6 * HOUR_MS),
      lastSignInAt: null,
      lastActiveAt: null,
      createdAt: ago(4 * DAY_MS),
    }),
    person('adm-grace', 'Grace', 'Olatunji', {
      status: 'no_role',
      accessRequested: true,
      invitedById: null,
      createdAt: ago(2 * DAY_MS),
    }),
  ];
}
