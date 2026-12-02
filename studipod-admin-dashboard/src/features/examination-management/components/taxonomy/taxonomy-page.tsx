'use client';

import { Eye, EyeOff, Globe, MapPin, Plus } from 'lucide-react';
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
import { DataList, ListSkeleton, Pagination, usePage, type Column } from '../shared/data-list';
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
    canManage && addLabel ? (
      <Button onClick={() => setIsAdding(true)}>
        <Plus aria-hidden className="size-4" />
        {addLabel}
      </Button>
    ) : null;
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
        { key: 'countries', label: 'Countries', count: countries.data?.length },
        { key: 'regions', label: 'Regions & time zones' },
        { key: 'languages', label: 'Languages', count: languages.data?.length },
        { key: 'groups', label: 'Profession groups', count: groups.data?.length },
      ]}
    />
  );

  return (
    <CataloguePage
      title="Taxonomy"
      description="Countries, regions, time zones, languages and profession groups used in onboarding."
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
const COUNTRY_HEADERS = [
  'Country',
  'Regions',
  'Time zones',
  'Exams',
  'Candidates',
  'In onboarding',
];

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
        title: hide ? 'Country hidden' : 'Country shown',
        description: hide
          ? `New candidates can’t choose ${country.name}. ${plural(country.candidates, 'candidate')} keep it.`
          : `Candidates can choose ${country.name} again.`,
      });
      setPending(null);
    } catch (error: unknown) {
      notifyCatalogueFailure(error);
    }
  };

  const actionsFor = (c: CatalogueCountry): RowAction[] => [
    {
      key: 'regions',
      label: 'Regions & time zones',
      icon: MapPin,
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
      className: 'w-[23%]',
      cell: (c) => (
        <span className="font-medium">
          <CountryName code={c.code} name={c.name} />
        </span>
      ),
    },
    { key: 'regions', header: 'Regions', className: 'w-[15%]', cell: describeRegions },
    {
      key: 'zones',
      header: 'Time zones',
      className: 'w-[17%]',
      cell: (c) =>
        c.timezones.length === 1 ? c.timezones[0] : plural(c.timezones.length, 'time zone'),
    },
    {
      key: 'exams',
      header: 'Exams',
      className: 'w-[10%] tabular-nums',
      cell: (c) => formatCount(c.exams),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      className: 'w-[11%] tabular-nums',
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
        <ListSkeleton headers={COUNTRY_HEADERS} />
      ) : countries.isError ? (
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
      ) : visible.length === 0 ? (
        <NoResults
          title={query ? `No countries match "${query.trim()}"` : 'No countries here'}
          description="Search by the country’s English name or its 2-letter code."
          onClear={() => {
            setQuery('');
            setVisibility('all');
          }}
        />
      ) : (
        <>
          <DataList
            label="Countries"
            columns={columns}
            rows={paging.rows}
            rowKey={(c) => c.code}
            menu={(c) => <RowMenu itemName={c.name} actions={actionsFor(c)} />}
          />
          <Pagination
            page={paging.page}
            pageCount={paging.pageCount}
            onChange={paging.setPage}
            summary={`Showing ${paging.from}–${paging.to} of ${plural(visible.length, 'country', 'countries')}`}
          />
        </>
      )}
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={() => void confirm()}
        isPending={setHidden.isPending}
        icon={pending?.hide === false ? Eye : EyeOff}
        tone={pending?.hide === false ? 'brand' : 'warning'}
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
