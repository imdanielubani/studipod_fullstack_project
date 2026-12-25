import {
  Bell,
  BookOpen,
  Calendar,
  Camera,
  ChartColumn,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  Flag,
  Settings,
  ShieldCheck,
  Shuffle,
  Users,
  UsersRound,
  Video,
  type LucideIcon,
} from 'lucide-react';

/**
 * Console navigation (Layout Patterns · Sidebar).
 *
 * Every page names the permission needed to see it, using the keys from the
 * Roles & Permissions matrix. Hiding links is presentation only: the backend
 * authorises every request. Groups with no visible pages are hidden.
 */

export type NavPage = {
  key: string;
  label: string;
  href: string;
  /**
   * Permission key required to see the page (for example "users.view"), or
   * EVERY_ADMINISTRATOR for pages anyone signed in may open.
   */
  permission: string;
  /**
   * True when app/(dashboard)/<href>/page.tsx exists. Set it when a screen is
   * built, so the catch-all route stops generating this address.
   */
  hasDedicatedPage?: true;
};

/** Used as a page's permission when every administrator may open it (My profile). */
export const EVERY_ADMINISTRATOR = 'every-administrator';

export type NavGroup = {
  key: string;
  label: string;
  icon: LucideIcon;
  pages: ReadonlyArray<NavPage>;
  /** A single link to its only page (no chevron and no list of pages). */
  isDirectLink?: true;
};

export type NavSection = {
  key: string;
  label: string;
  groups: ReadonlyArray<NavGroup>;
};

export const NAVIGATION: ReadonlyArray<NavSection> = [
  {
    key: 'operate',
    label: 'Operate',
    groups: [
      {
        key: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        isDirectLink: true,
        pages: [
          {
            key: 'overview',
            label: 'Overview',
            href: '/dashboard',
            permission: 'dashboard.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'users',
        label: 'Users',
        icon: Users,
        isDirectLink: true,
        pages: [
          {
            key: 'all-users',
            label: 'All users',
            href: '/users',
            permission: 'users.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'examinations',
        label: 'Examinations',
        icon: GraduationCap,
        pages: [
          {
            key: 'exam-catalogue',
            label: 'Exam catalogue',
            href: '/examinations',
            permission: 'exams.view',
            hasDedicatedPage: true,
          },
          {
            key: 'professions-levels',
            label: 'Professions & levels',
            href: '/examinations/professions',
            permission: 'exams.view',
            hasDedicatedPage: true,
          },
          {
            key: 'catalogue-requests',
            label: 'Requests',
            href: '/examinations/requests',
            permission: 'exams.view',
            hasDedicatedPage: true,
          },
          {
            key: 'taxonomy',
            label: 'Taxonomy',
            href: '/subjects',
            permission: 'exams.view',
            hasDedicatedPage: true,
          },
          {
            key: 'import-export',
            label: 'Import & export',
            href: '/examinations/import-export',
            // Anyone who can see the catalogue can export; importing needs exams.import.
            permission: 'exams.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'matching',
        label: 'Matching',
        icon: Shuffle,
        pages: [
          {
            key: 'match-configuration',
            label: 'Configuration',
            href: '/matching',
            permission: 'matching.view',
            hasDedicatedPage: true,
          },
          {
            key: 'match-activity',
            label: 'Activity',
            href: '/matching/activity',
            permission: 'matching.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'bookings',
        label: 'Bookings',
        icon: Calendar,
        pages: [
          {
            key: 'sessions',
            label: 'Sessions',
            href: '/bookings',
            permission: 'bookings.view',
            hasDedicatedPage: true,
          },
          {
            key: 'booking-problems',
            label: 'Problems',
            href: '/bookings/problems',
            permission: 'bookings.view',
            hasDedicatedPage: true,
          },
          {
            key: 'booking-settings',
            label: 'Booking settings',
            href: '/scheduling',
            permission: 'bookings.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'groups',
        label: 'Study groups',
        icon: UsersRound,
        isDirectLink: true,
        pages: [
          {
            key: 'study-groups',
            label: 'Study groups',
            href: '/groups',
            permission: 'groups.view',
            hasDedicatedPage: true,
          },
        ],
      },
    ],
  },
  {
    key: 'intelligence',
    label: 'Intelligence',
    groups: [
      {
        key: 'analytics',
        label: 'Analytics',
        icon: ChartColumn,
        isDirectLink: true,
        pages: [
          {
            key: 'analytics',
            label: 'Analytics',
            href: '/analytics',
            permission: 'analytics.view',
          },
        ],
      },
    ],
  },
  {
    key: 'trust-safety',
    label: 'Trust & safety',
    groups: [
      {
        key: 'moderation',
        label: 'Moderation',
        icon: Flag,
        pages: [
          {
            key: 'moderation-queue',
            label: 'Queue',
            href: '/moderation',
            permission: 'moderation.view',
            hasDedicatedPage: true,
          },
          {
            key: 'blocks',
            label: 'Blocks',
            href: '/moderation/blocks',
            permission: 'moderation.view',
            hasDedicatedPage: true,
          },
          {
            key: 'moderation-history',
            label: 'History',
            href: '/moderation/history',
            permission: 'moderation.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'feed',
        label: 'Feed',
        icon: Camera,
        pages: [
          {
            key: 'feed-posts',
            label: 'Posts',
            href: '/feed/posts',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
          {
            key: 'feed-reels',
            label: 'Reels',
            href: '/feed/reels',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
          {
            key: 'feed-comments',
            label: 'Comments',
            href: '/feed/comments',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
          {
            key: 'feed-photos',
            label: 'Photos',
            href: '/feed/photos',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
          {
            key: 'feed-collections',
            label: 'Collections',
            href: '/feed/collections',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
          {
            key: 'feed-stories',
            label: 'Stories',
            href: '/feed/stories',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
          {
            key: 'feed-posting-access',
            label: 'Posting access',
            href: '/feed/posting-access',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
          {
            key: 'feed-activity',
            label: 'Activity',
            href: '/feed/activity',
            permission: 'feed.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'support',
        label: 'Support',
        icon: LifeBuoy,
        pages: [
          {
            key: 'tickets',
            label: 'Tickets',
            href: '/support',
            permission: 'tickets.view',
            hasDedicatedPage: true,
          },
          {
            key: 'support-agents',
            label: 'Support agents',
            href: '/support/agents',
            permission: 'tickets.assign',
            hasDedicatedPage: true,
          },
          {
            key: 'help-centre',
            label: 'Help centre',
            href: '/support/help-centre',
            permission: 'help.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'content',
        label: 'Content',
        icon: BookOpen,
        pages: [
          {
            key: 'resource-library',
            label: 'Resource library',
            href: '/resources',
            permission: 'resources.view',
            hasDedicatedPage: true,
          },
          {
            key: 'reported-resources',
            label: 'Reported resources',
            href: '/resources/review',
            permission: 'resources.view',
            hasDedicatedPage: true,
          },
        ],
      },
    ],
  },
  {
    key: 'business',
    label: 'Business',
    groups: [
      {
        key: 'billing',
        label: 'Billing',
        icon: CreditCard,
        pages: [
          {
            key: 'billing-overview',
            label: 'Overview',
            href: '/billing',
            permission: 'billing.view',
            hasDedicatedPage: true,
          },
          {
            key: 'plans-pricing',
            label: 'Plans & pricing',
            href: '/billing/plans',
            permission: 'billing.view',
            hasDedicatedPage: true,
          },
          {
            key: 'subscriptions',
            label: 'Subscriptions',
            href: '/billing/subscriptions',
            permission: 'billing.view',
            hasDedicatedPage: true,
          },
          {
            key: 'transactions',
            label: 'Transactions',
            href: '/billing/transactions',
            permission: 'billing.view',
            hasDedicatedPage: true,
          },
          {
            key: 'entitlements',
            label: 'Entitlements',
            href: '/billing/entitlements',
            permission: 'billing.view',
            hasDedicatedPage: true,
          },
          {
            key: 'billing-settings',
            label: 'Billing settings',
            href: '/billing/settings',
            permission: 'billing.view',
            hasDedicatedPage: true,
          },
        ],
      },
      {
        key: 'video',
        label: 'Video',
        icon: Video,
        pages: [
          {
            key: 'video-rooms',
            label: 'Video rooms',
            href: '/video-sessions',
            permission: 'video.view',
          },
          {
            key: 'usage-limits',
            label: 'Usage & limits',
            href: '/video-sessions/usage',
            permission: 'video.view',
          },
          {
            key: 'failure-logs',
            label: 'Failure logs',
            href: '/video-sessions/failures',
            permission: 'video.view',
          },
        ],
      },
      {
        key: 'notifications',
        label: 'Notifications',
        icon: Bell,
        pages: [
          {
            key: 'templates',
            label: 'Templates',
            href: '/notifications',
            permission: 'notifications.view',
            hasDedicatedPage: true,
          },
          {
            key: 'delivery-log',
            label: 'Delivery log',
            href: '/notifications/delivery-log',
            permission: 'notifications.view',
            hasDedicatedPage: true,
          },
          {
            key: 'reminder-rules',
            label: 'Reminder rules',
            href: '/notifications/reminders',
            permission: 'notifications.view',
            hasDedicatedPage: true,
          },
          {
            key: 'announcements',
            label: 'Announcements',
            href: '/notifications/announcements',
            permission: 'notifications.view',
            hasDedicatedPage: true,
          },
        ],
      },
    ],
  },
  {
    key: 'platform',
    label: 'Platform',
    groups: [
      {
        key: 'admin-security',
        label: 'Admin & Security',
        icon: ShieldCheck,
        pages: [
          {
            key: 'admin-users',
            label: 'Admin users',
            href: '/administrators',
            permission: 'admins.view',
            hasDedicatedPage: true,
          },
          {
            key: 'roles-permissions',
            label: 'Roles & permissions',
            href: '/roles-permissions',
            permission: 'admins.view',
            hasDedicatedPage: true,
          },
          {
            key: 'audit-log',
            label: 'Audit log',
            href: '/audit-logs',
            permission: 'audit.view',
            hasDedicatedPage: true,
          },
          {
            key: 'legal-documents',
            label: 'Legal documents',
            href: '/legal',
            permission: 'legal.view',
            hasDedicatedPage: true,
          },
          { key: 'security', label: 'Security', href: '/security', permission: 'security.view' },
        ],
      },
      {
        key: 'settings',
        label: 'Settings',
        icon: Settings,
        pages: [
          {
            key: 'account',
            label: 'Account',
            href: '/profile',
            permission: EVERY_ADMINISTRATOR,
            hasDedicatedPage: true,
          },
          {
            key: 'email-templates',
            label: 'Email templates',
            href: '/settings/email-templates',
            permission: 'emails.view',
            hasDedicatedPage: true,
          },
        ],
      },
    ],
  },
];

/** Personal pages reached from the account menu. Every administrator can open them. */
export const ACCOUNT_PAGES = {
  profile: { label: 'My profile', href: '/profile' },
  security: { label: 'Security', href: '/profile/security' },
} as const;

/**
 * Addresses served by the catch-all route: every navigation page that does not
 * have its own screen yet. Any other address is a 404. The account pages
 * (My profile, Security) have their own screens under app/(dashboard)/profile.
 */
export function catchAllAddresses(sections: ReadonlyArray<NavSection> = NAVIGATION): string[] {
  const pages = sections.flatMap((section) =>
    section.groups.flatMap((group) => group.pages.filter((page) => !page.hasDedicatedPage)),
  );
  return pages.map((page) => page.href);
}

/** Grants access when the administrator holds the key or the wildcard "*", or the page is open to everyone. */
export function hasPermission(permissions: ReadonlyArray<string>, key: string): boolean {
  return key === EVERY_ADMINISTRATOR || permissions.includes('*') || permissions.includes(key);
}

/** Navigation reduced to what the administrator may see; empty groups and sections drop out. */
export function filterNavigation(
  permissions: ReadonlyArray<string>,
  sections: ReadonlyArray<NavSection> = NAVIGATION,
): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      groups: section.groups
        .map((group) => ({
          ...group,
          pages: group.pages.filter((page) => hasPermission(permissions, page.permission)),
        }))
        .filter((group) => group.pages.length > 0),
    }))
    .filter((section) => section.groups.length > 0);
}

export type NavLocation = { section: NavSection; group: NavGroup; page: NavPage };

function matchesPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The navigation entry for a URL. The longest matching page wins, so
 * "/examinations/professions" selects "Professions & levels", not "Exam catalogue".
 */
export function findNavLocation(
  pathname: string,
  sections: ReadonlyArray<NavSection> = NAVIGATION,
): NavLocation | null {
  let best: NavLocation | null = null;
  for (const section of sections) {
    for (const group of section.groups) {
      for (const page of group.pages) {
        if (!matchesPath(pathname, page.href)) continue;
        if (!best || page.href.length > best.page.href.length) best = { section, group, page };
      }
    }
  }
  return best;
}

/** The navigation page whose address is exactly `pathname`. */
export function findNavPageByHref(
  pathname: string,
  sections: ReadonlyArray<NavSection> = NAVIGATION,
): NavLocation | null {
  const location = findNavLocation(pathname, sections);
  return location && location.page.href === pathname ? location : null;
}
