'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';
import { replaceUrlInPlace } from '@/hooks/use-route-search-params';

import type { CantCreateReason, GroupDetail } from '../api';
import { useMyGroups } from '../hooks/use-groups';
import { CreateGateDialog } from './create-gate-dialog';
import { groupHref } from './group-card';
import { GroupFormDialog } from './group-form-dialog';
import { DiscoverPanel, InvitationsPanel, MyGroupsPanel } from './groups-panels';
import { GroupsError, GroupsLoading } from './groups-states';
import { GroupsTabs, type GroupsTab } from './groups-tabs';

/**
 * Groups: the header with Create group, and My groups, Invitations and Discover in tabs (the
 * tab lives in the address, so `/groups?tab=invitations` from a notification opens it).
 * Create group always shows; when the candidate can't create one yet it explains why.
 * Phones get the extended Create group button above the tab bar instead of the header one.
 */
export function GroupsPage({ initialTab }: { initialTab: GroupsTab }) {
  const t = useTranslations('Groups');
  const router = useRouter();
  const baseId = useId();
  const mine = useMyGroups();
  const [tab, setTab] = useState<GroupsTab>(initialTab);
  const [isCreating, setIsCreating] = useState(false);
  const [gate, setGate] = useState<CantCreateReason | null>(null);

  usePhonePageHeader({ title: t('title'), backHref: SHELL_ROUTES.home, hasTabBar: true });

  const idFor = (value: GroupsTab) => ({
    tab: `${baseId}-tab-${value}`,
    panel: `${baseId}-panel-${value}`,
  });

  const changeTab = (next: GroupsTab) => {
    setTab(next);
    // Keep the tab in the address so Back and a reload return to it.
    const search = next === 'mine' ? '' : `?tab=${next}`;
    replaceUrlInPlace(`${SHELL_ROUTES.groups}${search}`);
  };

  const startCreate = () => {
    const data = mine.data;
    if (data && !data.canCreate) {
      setGate(data.cantCreateReason ?? 'planRequired');
      return;
    }
    setIsCreating(true);
  };

  const created = (group: GroupDetail) => {
    setIsCreating(false);
    router.push(groupHref(group.id));
  };

  const panel = (() => {
    if (tab === 'invitations') return <InvitationsPanel />;
    if (tab === 'discover') return <DiscoverPanel onCreate={startCreate} />;
    if (mine.isError) {
      const reference = isApiError(mine.error) ? mine.error.requestId : undefined;
      return (
        <GroupsError
          onRetry={() => void mine.refetch()}
          isRetrying={mine.isFetching}
          reference={reference?.slice(0, 8).toUpperCase()}
        />
      );
    }
    if (!mine.data) return <GroupsLoading />;
    return (
      <MyGroupsPanel
        groups={mine.data.items}
        onCreate={startCreate}
        onDiscover={() => {
          changeTab('discover');
          requestAnimationFrame(() => document.getElementById(idFor('discover').tab)?.focus());
        }}
      />
    );
  })();

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 pb-24 md:gap-6 md:pb-0">
      <header className="flex flex-wrap items-start justify-between gap-4 max-md:contents">
        <div className="flex min-w-0 flex-col gap-1 max-md:contents">
          {/* Phones show the title in the top bar; the heading stays for screen readers. */}
          <h1 className="text-h2 font-semibold text-fg max-md:sr-only">{t('title')}</h1>
          <p className="max-w-[640px] text-body-md text-fg-secondary max-md:hidden">
            {t('subtitle')}
          </p>
        </div>
        <Button size="md" onClick={startCreate} className="max-md:hidden">
          <ShellIcon name="plus" size={18} />
          {t('createButton')}
        </Button>
      </header>

      <GroupsTabs
        value={tab}
        counts={{
          mine: mine.data?.items.length ?? null,
          invitations: mine.data?.invitationsCount ?? null,
        }}
        onChange={changeTab}
        idFor={idFor}
      />
      <div
        key={tab}
        role="tabpanel"
        id={idFor(tab).panel}
        aria-labelledby={idFor(tab).tab}
        className="flex min-w-0 flex-1 animate-enter flex-col"
      >
        {panel}
      </div>

      {/* Phones: the extended button floats above the tab bar. */}
      <Button
        size="md"
        onClick={startCreate}
        className={cn(
          'fixed right-4 bottom-[calc(81px+env(safe-area-inset-bottom))] z-20 h-12 animate-pop rounded-full px-5 shadow-elevation-md md:hidden',
        )}
      >
        <ShellIcon name="plus" size={20} />
        {t('createButton')}
      </Button>

      <GroupFormDialog
        open={isCreating}
        onClose={() => setIsCreating(false)}
        onDone={created}
        onBlocked={(reason) => {
          setIsCreating(false);
          setGate(reason);
          void mine.refetch();
        }}
      />
      <CreateGateDialog
        reason={gate}
        ownedLimit={mine.data?.ownedLimit ?? 10}
        onClose={() => setGate(null)}
      />
    </div>
  );
}
