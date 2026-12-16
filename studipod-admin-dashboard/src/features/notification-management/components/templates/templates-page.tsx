'use client';

import { BellRing, Eye, EyeOff, FileText, Mail } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Badge } from '@/components/ui/badge';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  RowMenu,
  SearchField,
  SegmentedTabs,
  type RowAction,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import {
  ListEmpty,
  LoadError,
  NoResults,
} from '@/features/examination-management/components/shared/states';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';

import { CHANNELS, TEMPLATES_PAGE_SIZE, type Channel, type TemplateRow } from '../../api/contract';
import { useTemplateList } from '../../api/queries';
import {
  CHANNEL_LABELS,
  channelInSentence,
  formatChanged,
  formatCount,
  groupLabel,
  isChannel,
  templateBadge,
} from '../../lib/format';
import { useNotificationPermissions } from '../../lib/permissions';
import {
  NOTIFICATIONS_CRUMB,
  NoNotificationsAccess,
  PushSetupWarning,
  editHref,
} from '../notifications-ui';
import {
  SendTestDialog,
  TurnOffDialog,
  TurnOnDialog,
  type MessageTarget,
} from './template-dialogs';

const SEARCH_DELAY_MS = 300;

type Popup = { kind: 'off' | 'on' | 'test'; target: MessageTarget } | null;

const COLUMNS: ReadonlyArray<Column<TemplateRow>> = [
  {
    key: 'message',
    header: 'Message',
    width: 330,
    cell: (row) => (
      <Link
        href={editHref(row.channel, row.key)}
        className="block min-w-0 rounded-sm focus-visible:shadow-focus focus-visible:outline-none"
      >
        <TwoLine primary={row.name} secondary={row.sentWhen} />
      </Link>
    ),
  },
  { key: 'group', header: 'Group', width: 140, cell: (row) => groupLabel(row.group) },
  {
    key: 'sent',
    header: 'Sent, 7 days',
    width: 150,
    cell: (row) => formatCount(row.sentLast7Days),
  },
  {
    key: 'changed',
    header: 'Last changed',
    width: 220,
    cell: (row) => formatChanged(row.updatedAt),
    hideOnPhone: true,
  },
  {
    key: 'status',
    header: 'Status',
    cell: (row) => {
      const { label, tone } = templateBadge(row);
      return (
        <Badge tone={tone} showDot>
          {label}
        </Badge>
      );
    },
  },
];

const channelTab = (value: string | null): Channel => (isChannel(value) ? value : 'email');

/** Notifications › Templates: every email, push and in-app message, and when it goes out. */
export function TemplatesPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { canView, canManage } = useNotificationPermissions();
  const channel = channelTab(params.get('channel'));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [popup, setPopup] = useState<Popup>(null);
  const term = useDebouncedValue(search.trim(), SEARCH_DELAY_MS);

  const list = useTemplateList({ channel, search: term, page }, canView);
  // One small request per channel for the tab and header counts.
  const email = useTemplateList({ channel: 'email', search: '', page: 1 }, canView);
  const push = useTemplateList({ channel: 'push', search: '', page: 1 }, canView);
  const inApp = useTemplateList({ channel: 'inApp', search: '', page: 1 }, canView);
  const totals: Record<Channel, number | undefined> = {
    email: email.data?.total,
    push: push.data?.total,
    inApp: inApp.data?.total,
  };

  const data = list.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / TEMPLATES_PAGE_SIZE)) : 1;
  const shown = data?.items.length ?? 0;

  const setChannel = (next: Channel) => {
    setPage(1);
    const query = next === 'email' ? '' : `?channel=${next}`;
    router.replace(`${pathname}${query}` as Route, { scroll: false });
  };

  const actionsFor = (row: TemplateRow): RowAction[] => {
    const target: MessageTarget = row;
    const actions: RowAction[] = [
      {
        key: 'edit',
        label: canManage ? 'Edit' : 'Open',
        icon: FileText,
        onSelect: () => router.push(editHref(row.channel, row.key)),
      },
    ];
    if (!canManage) return actions;
    actions.push({
      key: 'test',
      label: 'Send a test',
      icon: Mail,
      onSelect: () => setPopup({ kind: 'test', target }),
    });
    if (row.isAlwaysOn) return actions;
    actions.push(
      row.isEnabled
        ? {
            key: 'off',
            label: 'Turn off',
            icon: EyeOff,
            onSelect: () => setPopup({ kind: 'off', target }),
          }
        : {
            key: 'on',
            label: 'Turn on',
            icon: Eye,
            onSelect: () => setPopup({ kind: 'on', target }),
          },
    );
    return actions;
  };

  const what = `${channelInSentence(channel)} message`;
  const footer = (() => {
    if (!data) return '';
    const total = `${formatCount(data.total)} ${what}${data.total === 1 ? '' : 's'}`;
    if (data.total <= TEMPLATES_PAGE_SIZE) return `Showing ${formatCount(shown)} of ${total}`;
    const first = (page - 1) * TEMPLATES_PAGE_SIZE + 1;
    return `Showing ${first}–${first + shown - 1} of ${total}`;
  })();

  const allLoaded = CHANNELS.every((key) => totals[key] !== undefined);
  const isPushMissing = canView && email.data?.pushAvailable === false;

  return (
    <>
      <PageHeader
        title="Templates"
        description="The messages StudiPod sends to candidates, and when each one goes out."
        breadcrumb={[NOTIFICATIONS_CRUMB, { label: 'Templates' }]}
        stats={
          canView && allLoaded
            ? CHANNELS.map((key) => ({
                label: CHANNEL_LABELS[key],
                value: formatCount(totals[key] ?? 0),
              }))
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        {isPushMissing ? <PushSetupWarning className="mb-5" /> : null}
        <ContentCard className="overflow-hidden">
          {!canView ? (
            <NoNotificationsAccess />
          ) : (
            <>
              <Toolbar
                tabs={
                  <SegmentedTabs
                    label="Channel"
                    value={channel}
                    onChange={setChannel}
                    tabs={CHANNELS.map((key) => ({
                      key,
                      label: CHANNEL_LABELS[key],
                      count: totals[key],
                    }))}
                  />
                }
              >
                <SearchField
                  value={search}
                  onChange={(value) => {
                    setSearch(value);
                    setPage(1);
                  }}
                  placeholder="Message name"
                  label="Search messages"
                />
              </Toolbar>
              {list.isPending ? (
                <ListSkeleton columns={COLUMNS} label="Loading messages…" rows={8} />
              ) : (
                <div
                  key={channel}
                  className="transition-opacity data-[updating=true]:opacity-60"
                  data-updating={list.isPlaceholderData}
                >
                  <DataList
                    label={`${CHANNEL_LABELS[channel]} messages`}
                    columns={COLUMNS}
                    rows={list.isError ? [] : (data?.items ?? [])}
                    rowKey={(row) => `${row.channel}:${row.key}`}
                    onRowClick={(row) => router.push(editHref(row.channel, row.key))}
                    menu={(row) => <RowMenu itemName={row.name} actions={actionsFor(row)} />}
                    empty={
                      list.isError ? (
                        <LoadError
                          title="We couldn’t load the messages"
                          error={list.error}
                          onRetry={() => void list.refetch()}
                          isRetrying={list.isFetching}
                        />
                      ) : term ? (
                        <NoResults
                          title={`No messages match “${term}”`}
                          description="Check the name, or try another tab."
                          onClear={() => {
                            setSearch('');
                            setPage(1);
                          }}
                        />
                      ) : (
                        <ListEmpty
                          icon={BellRing}
                          title={`No ${channelInSentence(channel)} messages`}
                          description="Messages show here once StudiPod sends them on this channel."
                        />
                      )
                    }
                  />
                </div>
              )}
              {data && shown > 0 && !list.isError ? (
                <Pagination page={page} pageCount={pageCount} onChange={setPage} summary={footer} />
              ) : null}
            </>
          )}
        </ContentCard>
      </PageContent>
      {popup?.kind === 'off' ? (
        <TurnOffDialog target={popup.target} onClose={() => setPopup(null)} />
      ) : null}
      {popup?.kind === 'on' ? (
        <TurnOnDialog target={popup.target} onClose={() => setPopup(null)} />
      ) : null}
      {popup?.kind === 'test' ? (
        <SendTestDialog target={popup.target} onClose={() => setPopup(null)} />
      ) : null}
    </>
  );
}
