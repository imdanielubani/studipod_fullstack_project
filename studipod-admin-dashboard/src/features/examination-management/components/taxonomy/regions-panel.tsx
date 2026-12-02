'use client';

import { Globe, Pencil, Trash } from 'lucide-react';
import { useState } from 'react';

import { notify } from '@/components/ui/toast';

import type { CatalogueRegion } from '../../api/contract';
import { useCountries, useDeleteRegion, useRegions } from '../../api/queries';
import { inUseFrom, notifyCatalogueFailure } from '../../lib/errors';
import {
  countryInSentence,
  formatCount,
  matchesQuery,
  plural,
  shortCountryName,
} from '../../lib/format';
import { Toolbar, useCataloguePermissions } from '../shared/catalogue-page';
import { FilterMenu, RowMenu, SearchField, type RowAction } from '../shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  usePage,
  type Column,
} from '../shared/data-list';
import { BlockedDialog, ConfirmDialog } from '../shared/dialogs';
import { ByScreen, FlagIcon, ListEmpty, LoadError, NoResults, StatusBadge } from '../shared/states';
import { RegionFormDialog } from './taxonomy-dialogs';
import type { TaxonomyPanelProps } from './taxonomy-page';

type Dialog =
  | { kind: 'edit' | 'delete'; region: CatalogueRegion }
  | { kind: 'blocked'; region: CatalogueRegion; candidates: number };

/** "Europe/London · UK time"; several zones are listed together. */
export function describeZones(region: CatalogueRegion): string {
  return region.timezones
    .map((zone) => (zone.name && zone.name !== region.name ? `${zone.id} · ${zone.name}` : zone.id))
    .join(', ');
}

/** Regions and their time zones for one country at a time. */
export function RegionsPanel({
  tabs,
  addButton,
  isAdding,
  onAddClosed,
  countryCode,
  onCountryChange,
}: TaxonomyPanelProps & { countryCode: string; onCountryChange: (code: string) => void }) {
  const { canManage } = useCataloguePermissions();
  const countries = useCountries();
  const regions = useRegions(countryCode);
  const remove = useDeleteRegion();
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  const country = countries.data?.find((c) => c.code === countryCode);
  const countryName = country?.name ?? countryCode;
  const inCountry = countryInSentence(countryName);
  const shortName = shortCountryName(countryCode);
  const all = regions.data ?? [];
  const visible = all.filter((r) => matchesQuery(query, r.name, r.slug));
  const paging = usePage(visible, `${countryCode}|${query}`);

  const deleteRegion = async (region: CatalogueRegion) => {
    try {
      await remove.mutateAsync({ id: region.id, countryCode: region.countryCode });
      notify.success({
        id: 'region-deleted',
        title: `${region.name} deleted`,
        description: `It’s no longer a region in ${inCountry}.`,
      });
      close();
    } catch (error: unknown) {
      const inUse = inUseFrom(error);
      if (inUse)
        setDialog({ kind: 'blocked', region, candidates: inUse.candidates ?? region.candidates });
      else notifyCatalogueFailure(error);
    }
  };

  const actionsFor = (region: CatalogueRegion): RowAction[] =>
    canManage
      ? [
          {
            key: 'edit',
            label: 'Edit region',
            icon: Pencil,
            onSelect: () => setDialog({ kind: 'edit', region }),
          },
          {
            key: 'delete',
            label: 'Delete region',
            icon: Trash,
            tone: 'danger',
            onSelect: () =>
              setDialog(
                region.candidates > 0
                  ? { kind: 'blocked', region, candidates: region.candidates }
                  : { kind: 'delete', region },
              ),
          },
        ]
      : [];

  const columns: ReadonlyArray<Column<CatalogueRegion>> = [
    {
      key: 'region',
      header: `Region (${shortName})`,
      width: 340,
      cell: (r) => <TwoLine primary={r.name} secondary={`ID ${r.slug}`} />,
    },
    {
      key: 'zone',
      header: 'Time zone',
      width: 300,
      cell: describeZones,
      // Phones show the zone ID only.
      cardCell: (r) => (
        <ByScreen phone={r.timezones.map((zone) => zone.id).join(', ')}>
          {describeZones(r)}
        </ByScreen>
      ),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      width: 160,
      className: 'tabular-nums',
      cell: (r) => formatCount(r.candidates),
    },
    {
      key: 'status',
      header: 'In onboarding',
      cell: (r) => <StatusBadge status={r.status} liveLabel="Shown" />,
    },
  ];

  const target = dialog?.region;
  const formRegion = dialog?.kind === 'edit' ? dialog.region : undefined;
  return (
    <>
      <Toolbar
        tabs={tabs}
        action={addButton}
        showActionOnPhone={regions.isSuccess && all.length > 0}
      >
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Region name"
          label="Search regions"
        />
        <FilterMenu
          label="Country"
          phoneLabel={shortName}
          value={countryCode}
          width={280}
          onChange={(code) => {
            onCountryChange(code);
            setQuery('');
          }}
          // Countries with regions first, the busiest at the top; whole-country ones last.
          options={[...(countries.data ?? [])]
            .sort(
              (a, b) =>
                Number(b.regions > 0) - Number(a.regions > 0) ||
                b.candidates - a.candidates ||
                a.name.localeCompare(b.name),
            )
            .map((c) => ({
              value: c.code,
              label: c.name,
              count: c.regions > 0 ? formatCount(c.regions) : 'whole country',
              leading: <FlagIcon code={c.code} />,
            }))}
        />
      </Toolbar>

      {regions.isPending ? (
        <ListSkeleton columns={columns} label="Loading regions…" />
      ) : (
        <DataList
          label={`Regions in ${countryName}`}
          columns={columns}
          rows={regions.isError ? [] : paging.rows}
          rowKey={(r) => r.id}
          menu={(r) => <RowMenu itemName={r.name} actions={actionsFor(r)} width={240} />}
          empty={
            regions.isError ? (
              <LoadError
                title="We couldn’t load the regions"
                error={regions.error}
                onRetry={() => void regions.refetch()}
                isRetrying={regions.isFetching}
              />
            ) : all.length === 0 ? (
              <ListEmpty
                icon={Globe}
                title={`${countryName} uses one region`}
                description={
                  <ByScreen
                    phone={`Candidates there pick the whole country${
                      country?.timezones.length === 1 ? `, on ${country.timezones[0]} time` : ''
                    }.`}
                  >
                    {`Candidates in ${inCountry} pick the whole country${
                      country?.timezones.length === 1 ? `, on ${country.timezones[0]} time` : ''
                    }. Add regions if they need to be more precise.`}
                  </ByScreen>
                }
                action={addButton}
              />
            ) : (
              <NoResults
                title={`No regions match “${query.trim()}”`}
                description="Check the spelling or clear the search."
                onClear={() => setQuery('')}
              />
            )
          }
        />
      )}
      {regions.isSuccess && visible.length > 0 ? (
        <Pagination
          page={paging.page}
          pageCount={paging.pageCount}
          onChange={paging.setPage}
          summary={
            <ByScreen
              phone={`Showing ${paging.pageCount === 1 ? '' : `${paging.from}–${paging.to} of `}${formatCount(visible.length)} ${shortName} ${visible.length === 1 ? 'region' : 'regions'}`}
            >
              {`Showing ${paging.pageCount === 1 ? '' : `${paging.from}–${paging.to} of `}${plural(visible.length, 'region')} in ${inCountry}`}
            </ByScreen>
          }
        />
      ) : null}

      {isAdding || formRegion ? (
        <RegionFormDialog
          key={formRegion?.id ?? `new-${countryCode}`}
          onClose={() => {
            onAddClosed();
            close();
          }}
          countries={countries.data ?? []}
          countryCode={countryCode}
          region={formRegion}
        />
      ) : null}
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onClose={close}
        onConfirm={() => target && void deleteRegion(target)}
        isPending={remove.isPending}
        icon={Trash}
        tone="danger"
        title={`Delete ${target?.name ?? ''}?`}
        description="No candidate lives there, so it can be removed for good."
        effects={[`It’s removed from ${inCountry} in onboarding`, 'This can’t be undone']}
        confirmLabel="Delete region"
        pendingLabel="Deleting…"
        isDestructive
      />
      <BlockedDialog
        open={dialog?.kind === 'blocked'}
        onClose={close}
        title={`You can’t delete ${target?.name ?? ''}`}
        description={
          dialog?.kind === 'blocked'
            ? `${plural(dialog.candidates, 'candidate')} ${dialog.candidates === 1 ? 'lives' : 'live'} there. Rename it instead, or ask StudiPod support to move them to another region first.`
            : ''
        }
        actionLabel="Edit region"
        onAction={() => target && setDialog({ kind: 'edit', region: target })}
      />
    </>
  );
}
