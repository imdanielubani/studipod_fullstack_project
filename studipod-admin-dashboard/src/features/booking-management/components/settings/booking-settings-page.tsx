'use client';

import { RotateCcw } from 'lucide-react';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { useUnsavedChangesWarning } from '@/features/email-settings/lib/hooks';

import type { SettingsResponse } from '../../api/contract';
import { useBookingSettings, useSaveBookingSettings } from '../../api/queries';
import {
  formatDay,
  normaliseSettings,
  sameSettings,
  serverErrors,
  settingsErrors,
} from '../../lib/format';
import { useBookingsPermissions } from '../../lib/permissions';
import { BOOKINGS_CRUMB, LoadErrorState, NoBookingsAccess } from '../bookings-ui';
import {
  ReliabilitySection,
  RequestsSection,
  TimingSection,
  VisibilitySection,
  type DraftUpdate,
} from './settings-sections';

/** Bookings › Booking settings: the rules behind Sessions in the webapp. */
export function BookingSettingsPage() {
  const { canView } = useBookingsPermissions();
  const settings = useBookingSettings(canView);
  const data = settings.data;

  return (
    <>
      <PageHeader
        title="Booking settings"
        description="The rules behind Sessions in the webapp: request expiry, session lengths, who can join, timing, the weekly allowance and reliability."
        breadcrumb={[BOOKINGS_CRUMB, { label: 'Booking settings' }]}
        stats={
          data
            ? [
                { label: 'Requests expire', value: `${data.settings.requestExpiryDays} days` },
                { label: 'Sessions a week', value: String(data.settings.weeklyBookingLimit) },
                { label: 'Late within', value: `${data.settings.lateCancellationHours} hours` },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoBookingsAccess />
        ) : settings.isPending ? (
          <SettingsSkeleton />
        ) : settings.isError ? (
          <LoadErrorState
            title="We couldn’t load the booking settings"
            error={settings.error}
            onRetry={() => void settings.refetch()}
            isRetrying={settings.isFetching}
          />
        ) : (
          <SettingsEditor data={settings.data} />
        )}
      </PageContent>
    </>
  );
}

function SettingsEditor({ data }: { data: SettingsResponse }) {
  const { canManage } = useBookingsPermissions();
  const saved = data.settings;
  const [draft, setDraft] = useState(saved);
  const [fromServer, setFromServer] = useState<Record<string, string>>({});
  const save = useSaveBookingSettings();

  const hasChanges = !sameSettings(draft, saved);
  const isDefault = sameSettings(draft, data.defaults);
  useUnsavedChangesWarning(hasChanges);
  const ownErrors = settingsErrors(draft);
  const errors = { ...fromServer, ...ownErrors };
  const isValid = Object.keys(ownErrors).length === 0;

  const update: DraftUpdate = (change) => {
    setFromServer({});
    setDraft((current) => change(current));
  };

  const handleSave = () => {
    if (!isValid) {
      notify.warning({ title: 'Check the highlighted settings' });
      return;
    }
    save.mutate(normaliseSettings(draft), {
      onSuccess: (result) => {
        setDraft(result.settings);
        notify.success({
          title: 'Booking settings saved',
          description: 'Sessions in the webapp use them from now on.',
        });
      },
      onError: (error) => {
        setFromServer(serverErrors(error));
        notify.error({
          title: 'We couldn’t save the booking settings',
          description: 'Your changes are still here. Try again.',
        });
      },
    });
  };

  const lastChanged =
    data.updatedAt && data.updatedBy
      ? `Last changed by ${data.updatedBy.fullName} on ${formatDay(data.updatedAt)}.`
      : data.updatedAt
        ? `Last changed on ${formatDay(data.updatedAt)}.`
        : 'Using the default settings.';

  const sectionProps = { draft, update, errors, canManage };

  return (
    <>
      {!canManage ? (
        <Alert tone="info" title="You can view these settings" className="mb-5">
          Changing them needs the bookings.manage permission. {lastChanged}
        </Alert>
      ) : null}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <RequestsSection {...sectionProps} index={0} />
          <TimingSection {...sectionProps} index={2} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <VisibilitySection {...sectionProps} index={1} />
          <ReliabilitySection {...sectionProps} index={3} />
        </div>
      </div>

      {canManage ? (
        <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
          <p
            className="mr-auto min-w-0 text-body-sm text-fg-secondary max-sm:w-full"
            aria-live="polite"
          >
            {hasChanges ? 'You have unsaved changes.' : `All changes saved. ${lastChanged}`}
          </p>
          <Button
            variant="ghost"
            className="max-sm:mr-auto max-sm:px-2.5"
            disabled={isDefault || save.isPending}
            onClick={() => update(() => structuredClone(data.defaults))}
          >
            <RotateCcw aria-hidden className="size-4" />
            <span className="max-sm:sr-only">Reset to defaults</span>
          </Button>
          <Button
            variant="secondary"
            disabled={!hasChanges || save.isPending}
            onClick={() => {
              setDraft(saved);
              setFromServer({});
            }}
          >
            Discard changes
          </Button>
          <Button
            onClick={handleSave}
            disabled={!hasChanges}
            isLoading={save.isPending}
            loadingLabel="Saving…"
          >
            Save
          </Button>
        </div>
      ) : null}
    </>
  );
}

function SettingsSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2" aria-busy>
      <p role="status" className="sr-only">
        Loading the booking settings…
      </p>
      {[0, 1].map((column) => (
        <div key={column} className="flex flex-col gap-5">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
            >
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-80 max-w-full" />
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-12 w-full" />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
