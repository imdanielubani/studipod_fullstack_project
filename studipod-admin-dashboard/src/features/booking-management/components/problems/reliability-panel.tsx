'use client';

import { Ban, LockOpen } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';

import { MAX_RESTRICTION_DAYS, PROBLEMS_PAGE_SIZE, type ReliabilityRow } from '../../api/contract';
import {
  useBookingSettings,
  useLiftRestriction,
  useReliability,
  useRestrict,
} from '../../api/queries';
import { formatCount, formatDateTime, formatDay, plural } from '../../lib/format';
import { useBookingsPermissions } from '../../lib/permissions';
import { LoadErrorState, NumberField, PersonLink, SettingsCard } from '../bookings-ui';
import { NoteDialog } from '../note-dialog';

const DEFAULT_RESTRICTION_DAYS = 14;

function restrictionCell(row: ReliabilityRow) {
  return row.restriction ? (
    <Badge tone="danger" showDot>
      Restricted until {formatDay(row.restriction.until)}
    </Badge>
  ) : (
    <Badge tone="neutral">Can book</Badge>
  );
}

/** Candidates with too many strikes in the window, or a restriction in force. */
export function ReliabilityPanel({ index }: { index: number }) {
  const { canManage } = useBookingsPermissions();
  const [page, setPage] = useState(1);
  const [restricting, setRestricting] = useState<ReliabilityRow | null>(null);
  const [lifting, setLifting] = useState<ReliabilityRow | null>(null);
  const list = useReliability(page);
  const settings = useBookingSettings();
  const rules = settings.data?.settings.reliability;
  const data = list.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / PROBLEMS_PAGE_SIZE)) : 1;

  const columns: ReadonlyArray<Column<ReliabilityRow>> = [
    {
      key: 'candidate',
      header: 'Candidate',
      width: 300,
      cell: (row) => (
        <TwoLine
          primary={<PersonLink id={row.candidate.id} fullName={row.candidate.fullName} />}
          secondary={row.candidate.email}
        />
      ),
    },
    {
      key: 'strikes',
      header: 'Strikes',
      width: 250,
      cell: (row) => (
        <TwoLine
          primary={plural(row.strikes, 'strike')}
          secondary={`${plural(row.noShows, 'no-show')}, ${plural(row.lateCancellations, 'late cancellation')}`}
        />
      ),
      cardCell: (row) =>
        `${row.strikes}: ${plural(row.noShows, 'no-show')}, ${plural(row.lateCancellations, 'late cancellation')}`,
    },
    {
      key: 'last',
      header: 'Last strike',
      width: 170,
      cell: (row) => (row.lastStrikeAt ? formatDateTime(row.lastStrikeAt) : 'None'),
    },
    {
      key: 'restriction',
      header: 'Booking',
      cell: restrictionCell,
    },
  ];

  return (
    <SettingsCard
      index={index}
      title="Reliability"
      subtitle={
        rules
          ? `Candidates with ${rules.flagAfterStrikes} or more strikes in the last ${rules.windowDays} days, and anyone restricted. A strike is a late cancellation or a no-show that wasn’t cleared.`
          : 'Candidates with too many strikes, and anyone restricted. A strike is a late cancellation or a no-show that wasn’t cleared.'
      }
    >
      <div className="-mx-5 -mb-5 overflow-hidden rounded-b-xl border-t border-line md:-mx-6 md:-mb-6">
        {list.isPending ? (
          <ListSkeleton columns={columns} rows={4} label="Loading candidates…" />
        ) : list.isError ? (
          <LoadErrorState
            title="We couldn’t load reliability"
            error={list.error}
            onRetry={() => void list.refetch()}
            isRetrying={list.isFetching}
            placement="section"
          />
        ) : (
          <>
            <DataList
              label="Candidates flagged for reliability"
              columns={columns}
              rows={list.data.items}
              rowKey={(row) => row.candidate.id}
              menu={
                canManage
                  ? (row) =>
                      row.restriction ? (
                        <Button
                          variant="secondary"
                          className="h-8 px-3 text-body-sm"
                          onClick={() => setLifting(row)}
                          aria-label={`Lift restriction for ${row.candidate.fullName}`}
                        >
                          <LockOpen aria-hidden className="size-4" />
                          Lift
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          className="h-8 px-3 text-body-sm"
                          onClick={() => setRestricting(row)}
                          aria-label={`Restrict ${row.candidate.fullName}`}
                        >
                          <Ban aria-hidden className="size-4" />
                          Restrict
                        </Button>
                      )
                  : undefined
              }
              empty={
                <p className="px-5 py-16 text-center text-body-sm text-fg-secondary">
                  No candidates are flagged. Everyone is keeping their sessions.
                </p>
              }
            />
            {list.data.total > PROBLEMS_PAGE_SIZE ? (
              <Pagination
                page={page}
                pageCount={pageCount}
                onChange={setPage}
                summary={`${formatCount(list.data.total)} candidates`}
                className="border-t border-line"
              />
            ) : null}
          </>
        )}
      </div>

      {restricting ? (
        <RestrictDialog
          row={restricting}
          defaultDays={rules?.restrictionDays ?? DEFAULT_RESTRICTION_DAYS}
          onClose={() => setRestricting(null)}
        />
      ) : null}
      {lifting ? <LiftDialog row={lifting} onClose={() => setLifting(null)} /> : null}
    </SettingsCard>
  );
}

function RestrictDialog({
  row,
  defaultDays,
  onClose,
}: {
  row: ReliabilityRow;
  defaultDays: number;
  onClose: () => void;
}) {
  const [days, setDays] = useState(defaultDays);
  const restrict = useRestrict();
  const isValidDays = Number.isInteger(days) && days >= 1 && days <= MAX_RESTRICTION_DAYS;

  return (
    <NoteDialog
      icon={Ban}
      tone="danger"
      title={`Restrict ${row.candidate.fullName}?`}
      description="They can’t propose new sessions until the restriction ends. Sessions already confirmed stay as they are."
      confirmLabel="Restrict booking"
      pendingLabel="Restricting…"
      isPending={restrict.isPending}
      onConfirm={(note) => {
        if (!isValidDays) return;
        restrict.mutate(
          { userId: row.candidate.id, days, note },
          {
            onSuccess: () => {
              notify.success({
                title: `${row.candidate.fullName} is restricted`,
                description: `For ${plural(days, 'day')}.`,
              });
              onClose();
            },
            onError: () =>
              notify.error({
                title: 'We couldn’t restrict booking',
                description: 'Nothing was changed. Try again.',
              }),
          },
        );
      }}
      onClose={onClose}
    >
      <NumberField
        label="Restrict for"
        value={days}
        onChange={setDays}
        limits={{ min: 1, max: MAX_RESTRICTION_DAYS }}
        unit="days"
        error={isValidDays ? undefined : `Enter a whole number from 1 to ${MAX_RESTRICTION_DAYS}.`}
        helper={`Booking settings suggest ${plural(defaultDays, 'day')}.`}
      />
    </NoteDialog>
  );
}

function LiftDialog({ row, onClose }: { row: ReliabilityRow; onClose: () => void }) {
  const lift = useLiftRestriction();
  return (
    <DialogFrame
      open
      onClose={lift.isPending ? undefined : onClose}
      icon={LockOpen}
      title={`Lift ${row.candidate.fullName}’s restriction?`}
      description={
        row.restriction
          ? `They can book again straight away instead of on ${formatDay(row.restriction.until)}. Their strikes stay on their record.`
          : 'They can book again straight away.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={lift.isPending}>
            Cancel
          </Button>
          <Button
            isLoading={lift.isPending}
            loadingLabel="Lifting…"
            onClick={() =>
              lift.mutate(row.candidate.id, {
                onSuccess: () => {
                  notify.success({ title: `${row.candidate.fullName} can book again` });
                  onClose();
                },
                onError: () =>
                  notify.error({
                    title: 'We couldn’t lift the restriction',
                    description: 'Nothing was changed. Try again.',
                  }),
              })
            }
          >
            Lift restriction
          </Button>
        </>
      }
    />
  );
}
