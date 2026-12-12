'use client';

import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';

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

type AccountColumnsProps = {
  tabs: ReactNode;
  /** The identity card: photo, name, roles and key facts. */
  identity: ReactNode;
  /**
   * Where the identity card sits on phones and tablets: before the main column on
   * My profile (it holds the photo), after it on Security, so the security
   * controls come first.
   */
  identityPlacement?: 'start' | 'end';
  /** Extra cards under the identity on desktop, after everything else below 1280px. */
  aside?: ReactNode;
  children: ReactNode;
};

/**
 * Account page layout. The tabs span the full width so both columns start on the
 * same line. Desktop (≥1280px): a 320px column with the identity card and any
 * extra cards on the left, the main column on the right. Phones and tablets: one
 * column (tabs, then identity and main in the page's order, then the extra cards).
 */
export function AccountColumns({
  tabs,
  identity,
  identityPlacement = 'start',
  aside,
  children,
}: AccountColumnsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[320px_minmax(0,1fr)] xl:items-start">
      <div className="xl:col-span-2">{tabs}</div>
      <aside
        aria-label="Your account"
        className={cn(
          'flex min-w-0 flex-col gap-6 xl:col-start-1 xl:row-start-2',
          identityPlacement === 'end' && 'order-last xl:order-none',
        )}
      >
        {identity}
      </aside>
      <div className="flex min-w-0 flex-col gap-6 xl:col-start-2 xl:row-span-2 xl:row-start-2">
        {children}
      </div>
      {aside ? (
        <div className="order-last flex min-w-0 flex-col gap-6 xl:order-none xl:col-start-1 xl:row-start-3">
          {aside}
        </div>
      ) : null}
    </div>
  );
}
