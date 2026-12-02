'use client';

import { Eye, EyeOff, Globe } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';

import type { CatalogueCountry } from '../../api/contract';
import {
  useCountries,
  useLanguages,
  useProfessionGroups,
  useSetCountryHidden,
} from '../../api/queries';
import { notifyCatalogueFailure } from '../../lib/errors';
import { formatCount, matchesQuery, plural } from '../../lib/format';
import { CataloguePage, Toolbar, useCataloguePermissions } from '../shared/catalogue-page';
import {
  FilterMenu,
  RowMenu,
  SearchField,
  SegmentedTabs,
  type RowAction,
} from '../shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  usePage,
  type Column,
} from '../shared/data-list';
import { ConfirmDialog } from '../shared/dialogs';
import { CountryName, ListEmpty, LoadError, NoResults, StatusBadge } from '../shared/states';
import { GroupsPanel, LanguagesPanel } from './languages-groups-panels';
import { RegionsPanel } from './regions-panel';

export type TaxonomyTab = 'countries' | 'regions' | 'languages' | 'groups';
const ADD_LABELS: Partial<Record<TaxonomyTab, string>> = {
  regions: 'Add region',
  languages: 'Add language',
  groups: 'Add group',
};
const DEFAULT_COUNTRY = 'GB';

export type TaxonomyPanelProps = {
  tabs: ReactNode;
  addButton: ReactNode;
  isAdding: boolean;
  onAddClosed: () => void;
};

/** Taxonomy: countries, regions and time zones, languages and profession groups used in onboarding. */
export function TaxonomyPage() {
  const { canManage } = useCataloguePermissions();
  const countries = useCountries();
  const languages = useLanguages();
  const groups = useProfessionGroups();
  const [tab, setTab] = useState<TaxonomyTab>('countries');
  const [regionCountry, setRegionCountry] = useState(DEFAULT_COUNTRY);
  const [isAdding, setIsAdding] = useState(false);

  const addLabel = ADD_LABELS[tab];
  const addButton =
    canManage && addLabel ? <Button onClick={() => setIsAdding(true)}>{addLabel}</Button> : null;
  const panel = { addButton, isAdding, onAddClosed: () => setIsAdding(false) };
  const tabs = (
    <SegmentedTabs
      label="Taxonomy lists"
      value={tab}
      onChange={(next) => {
        setTab(next);
        setIsAdding(false);
      }}
      tabs={[
        {
          key: 'countries',
          label: 'Countries',
          count: countries.data?.length,
          hideCountOnPhone: true,
        },
        { key: 'regions', label: 'Regions & time zones', compactLabel: 'Regions' },
        {
          key: 'languages',
          label: 'Languages',
          count: languages.data?.length,
          hideCountOnPhone: true,
        },
        {
          key: 'groups',
          label: 'Profession groups',
          compactLabel: 'Groups',
          count: groups.data?.length,
          hideCountOnPhone: true,
        },
      ]}
    />
  );

  return (
    <CataloguePage
      title="Taxonomy"
      description="Countries, regions, time zones, languages and profession groups used in onboarding."
      phoneDescription="Countries, regions, languages and profession groups used in onboarding."
      stats={
        countries.isSuccess && languages.isSuccess
          ? [
              { label: 'Countries', value: formatCount(countries.data.length) },
              {
                label: 'With regions',
                value: formatCount(countries.data.filter((c) => c.regions > 0).length),
              },
              { label: 'Languages', value: formatCount(languages.data.length) },
            ]
          : undefined
      }
      actions={addButton}
    >
      {tab === 'countries' ? (
        <CountriesPanel
          tabs={tabs}
          onShowRegions={(code) => {
            setRegionCountry(code);
            setTab('regions');
          }}
        />
      ) : tab === 'regions' ? (
        <RegionsPanel
          tabs={tabs}
          {...panel}
          countryCode={regionCountry}
          onCountryChange={setRegionCountry}
        />
      ) : tab === 'languages' ? (
        <LanguagesPanel tabs={tabs} {...panel} />
      ) : (
        <GroupsPanel tabs={tabs} {...panel} />
      )}
    </CataloguePage>
  );
}

type Visibility = 'all' | 'shown' | 'hidden';

/** "12 regions", "16 states" or "Whole country". */
export function describeRegions(country: CatalogueCountry): string {
  if (country.regions === 0) return 'Whole country';
  return plural(country.regions, country.regionKind);
}

function CountriesPanel({
  tabs,
  onShowRegions,
}: {
  tabs: ReactNode;
  onShowRegions: (code: string) => void;
}) {
  const { canManage } = useCataloguePermissions();
  const countries = useCountries();
  const setHidden = useSetCountryHidden();
  const [query, setQuery] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('all');
  const [pending, setPending] = useState<{ country: CatalogueCountry; hide: boolean } | null>(null);

  const all = countries.data ?? [];
  const visible = all.filter(
    (c) =>
      (visibility === 'all' || (visibility === 'hidden') === c.hidden) &&
      matchesQuery(query, c.name, c.code),
  );
  const paging = usePage(visible, `${visibility}|${query}`);

  const confirm = async () => {
    if (!pending) return;
    const { country, hide } = pending;
    try {
      await setHidden.mutateAsync({ code: country.code, hidden: hide });
      notify.success({
        id: 'country-visibility',
        title: hide ? `${country.name} is hidden` : `${country.name} is shown`,
        description: hide
          ? `New candidates can’t choose it. ${plural(country.candidates, 'candidate')} keep it.`
          : 'Candidates can choose it again.',
      });
      setPending(null);
    } catch (error: unknown) {
      notifyCatalogueFailure(error);
    }
  };

  const actionsFor = (c: CatalogueCountry): RowAction[] => [
    {
      key: 'regions',
      label: 'Manage regions',
      icon: Globe,
      onSelect: () => onShowRegions(c.code),
    },
    ...(canManage
      ? [
          c.hidden
            ? {
                key: 'show',
                label: 'Show in onboarding',
                icon: Eye,
                onSelect: () => setPending({ country: c, hide: false }),
              }
            : {
                key: 'hide',
                label: 'Hide from onboarding',
                icon: EyeOff,
                onSelect: () => setPending({ country: c, hide: true }),
              },
        ]
      : []),
  ];

  const columns: ReadonlyArray<Column<CatalogueCountry>> = [
    {
      key: 'country',
      header: 'Country',
      width: 260,
      cell: (c) => <CountryName code={c.code} name={c.name} />,
      // Cards: the name, with the code and regions underneath.
      cardCell: (c) => (
        <TwoLine primary={c.name} secondary={`${c.code} · ${describeRegions(c).toLowerCase()}`} />
      ),
    },
    {
      key: 'regions',
      header: 'Regions',
      width: 170,
      cell: describeRegions,
      cardHeader: 'Country',
      cardCell: (c) => <CountryName code={c.code} name={c.name} />,
    },
    {
      key: 'zones',
      header: 'Time zones',
      width: 200,
      cell: (c) =>
        c.timezones.length === 1 ? c.timezones[0] : plural(c.timezones.length, 'time zone'),
    },
    {
      key: 'exams',
      header: 'Exams',
      width: 110,
      className: 'tabular-nums',
      hideOnPhone: true,
      cell: (c) => formatCount(c.exams),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      width: 120,
      className: 'tabular-nums',
      cell: (c) => formatCount(c.candidates),
    },
    {
      key: 'status',
      header: 'In onboarding',
      cell: (c) => <StatusBadge status={c.hidden ? 'hidden' : 'live'} liveLabel="Shown" />,
    },
  ];

  const country = pending?.country;
  return (
    <>
      <Toolbar tabs={tabs}>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Country name or code"
          label="Search countries"
        />
        <FilterMenu
          label="Shown and hidden"
          phoneLabel="Shown"
          value={visibility}
          onChange={(value) => setVisibility(value as Visibility)}
          options={[
            { value: 'all', label: 'Shown and hidden' },
            { value: 'shown', label: 'Shown in onboarding' },
            { value: 'hidden', label: 'Hidden from onboarding' },
          ]}
        />
      </Toolbar>
      {countries.isPending ? (
        <ListSkeleton columns={columns} label="Loading countries…" />
      ) : (
        <DataList
          label="Countries"
          columns={columns}
          rows={countries.isError ? [] : paging.rows}
          rowKey={(c) => c.code}
          menu={(c) => <RowMenu itemName={c.name} actions={actionsFor(c)} width={260} />}
          empty={
            countries.isError ? (
              <LoadError
                title="We couldn’t load the taxonomy"
                error={countries.error}
                onRetry={() => void countries.refetch()}
                isRetrying={countries.isFetching}
              />
            ) : all.length === 0 ? (
              <ListEmpty
                icon={Globe}
                title="No countries"
                description="The country list comes with StudiPod and can’t be edited here."
              />
            ) : (
              <NoResults
                title={query ? `No countries match “${query.trim()}”` : 'No countries here'}
                description={
                  query
                    ? 'The list has the 193 UN member states and 2 observer states. Check the spelling.'
                    : 'Nothing matches this filter.'
                }
                onClear={() => {
                  setQuery('');
                  setVisibility('all');
                }}
              />
            )
          }
        />
      )}
      {countries.isSuccess && visible.length > 0 ? (
        <Pagination
          page={paging.page}
          pageCount={paging.pageCount}
          onChange={paging.setPage}
          summary={
            paging.pageCount === 1
              ? `Showing ${plural(visible.length, 'country', 'countries')}`
              : `Showing ${paging.from}–${paging.to} of ${plural(visible.length, 'country', 'countries')}`
          }
        />
      ) : null}
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={() => void confirm()}
        isPending={setHidden.isPending}
        icon={pending?.hide === false ? Eye : EyeOff}
        tone={pending?.hide === false ? 'success' : 'warning'}
        title={
          pending?.hide === false
            ? `Show ${country?.name ?? ''} in onboarding?`
            : `Hide ${country?.name ?? ''} from onboarding?`
        }
        description={
          pending?.hide === false
            ? 'Candidates can choose it again in step 2.'
            : 'Use this only for countries StudiPod can’t serve. Nothing is deleted.'
        }
        effects={
          pending?.hide === false
            ? [`New candidates can choose ${country?.name ?? 'it'} in step 2`]
            : [
                `New candidates can’t choose ${country?.name ?? 'it'} in step 2`,
                `The ${plural(country?.candidates ?? 0, 'candidate')} who chose it keep it`,
                'You can show it again at any time',
              ]
        }
        confirmLabel={pending?.hide === false ? 'Show country' : 'Hide country'}
        pendingLabel={pending?.hide === false ? 'Showing…' : 'Hiding…'}
      />
    </>
  );
}
