'use client';

import Link from 'next/link';
import type { Route } from 'next';
import type { CSSProperties, ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ACCOUNT_PAGES } from '@/config/navigation';
import { cn } from '@/lib/utils';

export type AccountTab = 'profile' | 'security';

const TABS: Record<AccountTab, { tab: string; title: string; href: string; description: string }> =
  {
    profile: {
      tab: 'Profile',
      title: ACCOUNT_PAGES.profile.label,
      href: ACCOUNT_PAGES.profile.href,
      description: 'How you appear to other admins in queues, assignments and the audit log.',
    },
    security: {
      tab: 'Security',
      title: ACCOUNT_PAGES.security.label,
      href: ACCOUNT_PAGES.security.href,
      description: 'Keep your admin account safe. Every change here is recorded in the audit log.',
    },
  };

/** Page header and body for an account page (My profile, Security). */
export function AccountPage({ tab, children }: { tab: AccountTab; children: ReactNode }) {
  const { title, description } = TABS[tab];
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        breadcrumb={[{ label: 'Account', href: ACCOUNT_PAGES.profile.href }, { label: title }]}
      />
      {/* Phones: 16px between the header and the tabs; larger screens overlap the header. */}
      <PageContent className="pt-4 md:pt-0">{children}</PageContent>
    </>
  );
}

/** Profile / Security switch at the top of the main column. */
export function AccountTabs({ active }: { active: AccountTab }) {
  return (
    <nav
      aria-label="Account"
      className="flex w-fit gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-elevation-sm"
    >
      {(Object.keys(TABS) as AccountTab[]).map((key) => {
        const isActive = key === active;
        return (
          <Link
            key={key}
            href={TABS[key].href as Route}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex h-8 items-center rounded-md px-3 text-body-md font-medium transition-colors',
              'focus-visible:shadow-focus focus-visible:outline-none',
              isActive
                ? 'bg-brand-soft text-fg shadow-[0_1px_1px_rgb(15_23_42/0.05)]'
                : 'text-fg-secondary hover:bg-subtle hover:text-fg',
            )}
          >
            {TABS[key].tab}
          </Link>
        );
      })}
    </nav>
  );
}

const STAGGER_MS = 50;

/**
 * Entrance for a block on an account page: a short fade and rise, staggered by
 * `index`. Only runs when the system allows motion.
 */
export function enter(index = 0): { className: string; style: CSSProperties } {
  return {
    className:
      'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-backwards motion-safe:animation-duration-300 motion-safe:ease-ui-out',
    style: { animationDelay: `${index * STAGGER_MS}ms` },
  };
}

type AccountBodyProps = {
  tab: AccountTab;
  /** The profile header card, or its placeholder while the profile loads. */
  header?: ReactNode;
  children: ReactNode;
};

/**
 * Account page body: the Profile / Security switch, the full-width profile header
 * card, then the page's sections, one under the other.
 */
export function AccountBody({ tab, header, children }: AccountBodyProps) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AccountTabs active={tab} />
      {header ? (
        <section aria-label="Your account" className="min-w-0">
          {header}
        </section>
      ) : null}
      {children}
    </div>
  );
}
