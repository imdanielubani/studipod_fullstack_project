'use client';

import { useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/features/examination-management/components/shared/data-list';
import { useAdministratorList } from '@/features/administrator-management/api/queries';
import {
  AdministratorStatusBadge,
  PersonCell,
  SettingsCard,
} from '@/features/administrator-management/components/team-ui';
import { pageSummary, plural } from '@/features/administrator-management/lib/format';

/** Everyone who holds the role, 20 at a time, each linking to their admin page. */
export function RoleMembersCard({ roleId, index }: { roleId: string; index: number }) {
  const [page, setPage] = useState(1);
  const list = useAdministratorList({ status: 'all', search: '', roleId, page });
  const data = list.data;
  return (
    <SettingsCard
      title="Members"
      subtitle={
        data ? plural(data.total, 'person holds', 'people hold') + ' this role.' : undefined
      }
      index={index}
    >
      {list.isPending ? (
        <div className="flex flex-col gap-3" aria-busy>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-8 w-full" />
          ))}
        </div>
      ) : list.isError ? (
        <p className="text-body-sm text-danger-fg">We couldn’t load the members.</p>
      ) : data && data.items.length > 0 ? (
        <>
          <ul className="-mx-1 flex flex-col divide-y divide-line">
            {data.items.map((person) => (
              <li key={person.id} className="flex items-center gap-3 px-1 py-2.5">
                <div className="min-w-0 flex-1">
                  <PersonCell
                    id={person.id}
                    fullName={person.fullName}
                    initials={person.initials}
                    photoUrl={person.photoUrl}
                    email={person.email}
                    isYou={person.isYou}
                  />
                </div>
                <AdministratorStatusBadge status={person.status} className="shrink-0" />
              </li>
            ))}
          </ul>
          <Pagination
            page={data.page}
            pageCount={Math.max(1, Math.ceil(data.total / data.pageSize))}
            onChange={setPage}
            summary={pageSummary(page, data.pageSize, data.items.length, data.total, 'member')}
            className="px-0 pb-0 max-md:flex-col max-md:items-start"
          />
        </>
      ) : (
        <p className="text-body-sm text-fg-secondary">Nobody holds this role yet.</p>
      )}
    </SettingsCard>
  );
}
