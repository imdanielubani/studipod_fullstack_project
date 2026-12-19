'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Download, ScrollText } from 'lucide-react';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import {
  FilterMenu,
  SearchField,
  SegmentedTabs,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
} from '@/features/examination-management/components/shared/data-list';
import {
  ListEmpty,
  LoadError,
  NoResults,
} from '@/features/examination-management/components/shared/states';
import { downloadCsv } from '@/features/examination-management/lib/csv';
import { isApiError } from '@/services/http/api-error';
import { cn } from '@/lib/utils';

import {
  AUDIT_LIMITS,
  NO_AUDIT_FILTERS,
  type AuditArea,
  type AuditFilterOptions,
  type AuditFilters,
  type AuditOutcome,
  type AuditRow,
} from '../api/contract';
import { auditKeys, useAuditFilterOptions, useAuditList, useExportAudit } from '../api/queries';
import {
  FALLBACK_AREA_LABELS,
  FALLBACK_TARGET_LABELS,
  auditFooter,
  dateRangeLabel,
  exportFileName,
  filtersFromParams,
  formatCount,
  hasAnyFilter,
  paramsFromFilters,
} from '../lib/format';
import { useAuditPermissions } from '../lib/permissions';
import { auditColumns } from './audit-columns';
import { AuditDetailSheet } from './audit-detail-sheet';
import {
  ActiveFilters,
  DatesButton,
  DatesDialog,
  PhonePager,
  type FilterChip,
} from './audit-filters';
import { AUDIT_CRUMB, NoAuditAccess } from './audit-ui';

const SEARCH_DELAY_MS = 300;
const ANY = '';
type OutcomeTab = AuditOutcome | 'all';

const DESCRIPTION =
  'Every sign-in and every change made in the console, with who did it and from where. Nothing here can be edited or deleted.';

/** Admin & Security › Audit log: who did what, when and from where. Read only. */
export function AuditLogPage() {
  const { canView } = useAuditPermissions();
  if (!canView) {
    return (
      <>
        <PageHeader
          title="Audit log"
          description={DESCRIPTION}
          breadcrumb={[AUDIT_CRUMB, { label: 'Audit log' }]}
        />
        <PageContent className="pt-4 md:pt-0">
          <ContentCard className="overflow-hidden">
            <NoAuditAccess />
          </ContentCard>
        </PageContent>
      </>
    );
  }
  return <AuditLog />;
}

function labelOf(
  options: AuditFilterOptions | undefined,
  kind: 'areas' | 'targetTypes',
  key: string,
) {
  const fallback =
    kind === 'areas'
      ? FALLBACK_AREA_LABELS[key as AuditArea]
      : FALLBACK_TARGET_LABELS[key as keyof typeof FALLBACK_TARGET_LABELS];
  return options?.[kind].find((option) => option.key === key)?.label ?? fallback ?? key;
}

function AuditLog() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const { page, ...filters } = filtersFromParams(new URLSearchParams(params.toString()));
  const [searchInput, setSearchInput] = useState(filters.search);
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [open, setOpen] = useState<AuditRow | null>(null);
  const [isChoosingDates, setIsChoosingDates] = useState(false);

  const options = useAuditFilterOptions();
  const list = useAuditList({ ...filters, page });
  const exporter = useExportAudit();
  const columns = auditColumns(setOpen);

  const goTo = (next: AuditFilters, nextPage = 1) => {
    const query = paramsFromFilters(next, nextPage);
    router.replace(`${pathname}${query ? `?${query}` : ''}` as Route, { scroll: false });
  };
  const change = (patch: Partial<AuditFilters>) => goTo({ ...filters, ...patch });

  // The typed search reaches the address once typing pauses.
  useEffect(() => {
    if (search === filters.search.trim()) return;
    goTo({ ...filters, search });
    // goTo and filters follow the address; only a new search should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const clearAll = () => {
    setSearchInput('');
    goTo(NO_AUDIT_FILTERS);
  };

  const administrators = options.data?.administrators ?? [];
  const chosenAdmin = administrators.find((admin) => admin.id === filters.administratorId);
  const adminOptions = [
    { value: ANY, label: 'All administrators' },
    ...administrators.map((admin) => ({
      value: admin.id,
      label: admin.fullName,
      leading: <Avatar initials={admin.initials} photoUrl={admin.photoUrl} className="size-6" />,
    })),
    ...(filters.administratorId && !chosenAdmin
      ? [{ value: filters.administratorId, label: 'Chosen administrator' }]
      : []),
  ];
  const areaOptions = [
    { value: ANY, label: 'All areas' },
    ...(
      options.data?.areas ??
      Object.entries(FALLBACK_AREA_LABELS).map(([key, label]) => ({ key, label }))
    ).map((area) => ({ value: area.key, label: area.label })),
  ];

  const targetRow = list.data?.items.find(
    (row) => row.target?.type === filters.targetType && row.target.id === filters.targetId,
  );
  const range = dateRangeLabel(filters.from, filters.to);
  const chips: FilterChip[] = [
    ...(filters.administratorId
      ? [
          {
            key: 'administrator',
            label: chosenAdmin?.fullName ?? 'Chosen administrator',
            onRemove: () => change({ administratorId: null }),
          },
        ]
      : []),
    ...(filters.area
      ? [
          {
            key: 'area',
            label: labelOf(options.data, 'areas', filters.area),
            onRemove: () => change({ area: null }),
          },
        ]
      : []),
    ...(range
      ? [{ key: 'dates', label: range, onRemove: () => change({ from: null, to: null }) }]
      : []),
    ...(filters.targetType
      ? [
          {
            key: 'target',
            label: `${labelOf(options.data, 'targetTypes', filters.targetType)}: ${
              targetRow?.target?.label ?? filters.targetId ?? 'any'
            }`,
            onRemove: () => change({ targetType: null, targetId: null }),
          },
        ]
      : []),
  ];

  const runExport = () => {
    exporter.mutate(filters, {
      onSuccess: (file) => {
        downloadCsv(file.fileName ?? exportFileName(), file.csv);
        if (file.truncated) {
          const matched = file.totalRows === null ? 'more' : formatCount(file.totalRows);
          notify.warning({
            title: `Exported the newest ${formatCount(AUDIT_LIMITS.exportRows)} of ${matched} events`,
            description:
              'One file holds up to that many. Narrow the filters, for example a shorter date range, to export the rest.',
          });
        } else {
          notify.success({
            title: 'Audit log exported',
            description: 'Newest first, with your filters.',
          });
        }
        // The export itself is written to the log.
        void queryClient.invalidateQueries({ queryKey: auditKeys.lists() });
      },
      onError: (error) => {
        notify.error({
          title: 'We couldn’t export the audit log',
          description: isApiError(error)
            ? `Try again. If it keeps happening, quote reference ${error.requestId}.`
            : 'Check your connection and try again.',
        });
      },
    });
  };

  const data = list.data;
  const rows = list.isError || !data ? [] : data.items;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const summary = data ? auditFooter(data.page, data.pageSize, rows.length, data.total) : '';
  const isFiltered = hasAnyFilter(filters);

  return (
    <>
      <PageHeader
        title="Audit log"
        description={DESCRIPTION}
        breadcrumb={[AUDIT_CRUMB, { label: 'Audit log' }]}
        stats={
          data
            ? [{ label: isFiltered ? 'Matching events' : 'Events', value: formatCount(data.total) }]
            : undefined
        }
        showStatsOnPhone={false}
        actions={
          <Button
            variant="secondary"
            onClick={runExport}
            isLoading={exporter.isPending}
            loadingLabel="Exporting…"
            disabled={list.isError}
          >
            <Download aria-hidden className="size-4" />
            Export CSV
          </Button>
        }
      />
      <PageContent className="pt-4 md:pt-0">
        <ContentCard className="overflow-hidden shadow-elevation-sm">
          <div className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
            <SegmentedTabs<OutcomeTab>
              label="Outcome"
              value={filters.outcome ?? 'all'}
              onChange={(next) => change({ outcome: next === 'all' ? null : next })}
              tabs={[
                { key: 'all', label: 'All' },
                { key: 'success', label: 'Succeeded' },
                { key: 'failure', label: 'Failed' },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2.5 [&>label]:w-full md:[&>label]:w-[240px] md:[&>label]:flex-1 lg:[&>label]:flex-none">
              <SearchField
                value={searchInput}
                onChange={setSearchInput}
                placeholder="Name, email or action"
                label="Search the audit log"
              />
              <FilterMenu
                label="Administrator"
                phoneLabel="Administrator"
                options={adminOptions}
                value={filters.administratorId ?? ANY}
                onChange={(next) => change({ administratorId: next || null })}
                width={280}
              />
              <FilterMenu
                label="Area"
                phoneLabel="Area"
                options={areaOptions}
                value={filters.area ?? ANY}
                onChange={(next) => change({ area: (next || null) as AuditArea | null })}
                width={240}
              />
              <DatesButton isOn={Boolean(range)} onClick={() => setIsChoosingDates(true)} />
            </div>
          </div>
          <ActiveFilters chips={chips} onClearAll={clearAll} />

          {list.isPending ? (
            <ListSkeleton columns={columns} label="Loading the audit log…" />
          ) : (
            <div
              aria-busy={list.isPlaceholderData || undefined}
              className={cn(
                'transition-opacity duration-200',
                list.isPlaceholderData && 'opacity-60',
              )}
            >
              <DataList
                label="Audit events"
                columns={columns}
                rows={rows}
                rowKey={(row) => row.id}
                onRowClick={setOpen}
                empty={
                  list.isError ? (
                    <LoadError
                      title="We couldn’t load the audit log"
                      error={list.error}
                      onRetry={() => void list.refetch()}
                      isRetrying={list.isFetching}
                    />
                  ) : isFiltered ? (
                    <NoResults
                      title={
                        filters.search
                          ? `Nothing matches “${filters.search}”`
                          : 'No events match these filters'
                      }
                      description="Try another name, area or date range."
                      onClear={clearAll}
                      clearLabel="Clear filters"
                    />
                  ) : (
                    <ListEmpty
                      icon={ScrollText}
                      title="Nothing recorded yet"
                      description="Sign-ins and changes made in the console show here as they happen."
                    />
                  )
                }
              />
              {data && rows.length > 0 ? (
                <>
                  <Pagination
                    page={data.page}
                    pageCount={pageCount}
                    onChange={(next) => goTo(filters, next)}
                    summary={`${summary} · newest first`}
                    className="max-md:hidden"
                  />
                  <PhonePager
                    page={data.page}
                    pageCount={pageCount}
                    onChange={(next) => goTo(filters, next)}
                    summary={summary}
                  />
                </>
              ) : null}
            </div>
          )}
        </ContentCard>
      </PageContent>

      {open ? (
        <AuditDetailSheet
          key={open.id}
          row={open}
          onClose={() => setOpen(null)}
          onShowAdministrator={(administratorId) => {
            setOpen(null);
            change({ administratorId });
          }}
        />
      ) : null}
      {isChoosingDates ? (
        <DatesDialog
          from={filters.from}
          to={filters.to}
          onClose={() => setIsChoosingDates(false)}
          onApply={(next) => {
            setIsChoosingDates(false);
            change(next);
          }}
        />
      ) : null}
    </>
  );
}
