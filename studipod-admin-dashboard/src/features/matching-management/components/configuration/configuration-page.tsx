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
import { useMatchingSettings, useSaveMatchingSettings } from '../../api/queries';
import { useMatchingPermissions } from '../../lib/permissions';
import { formatDay, sameSettings, serverErrors, settingsErrors } from '../../lib/rules';
import { LoadErrorState, MATCHING_CRUMB, NoMatchingAccess } from '../matching-ui';
import { MatchChecker } from './match-checker';
import { DiscoverSection, FixedRulesSection, RequestsSection } from './rule-sections';
import { ScoreSection, type DraftUpdate } from './score-section';

/** Matching › Configuration: the rules behind Find partners, plus the Match checker. */
export function MatchingConfigurationPage() {
  const { canView } = useMatchingPermissions();
  const settings = useMatchingSettings();
  const data = settings.data;

  return (
    <>
      <PageHeader
        title="Matching configuration"
        description="The rules behind Find partners in the webapp: how matches are scored, what Discover shows first and how connection requests work."
        breadcrumb={[MATCHING_CRUMB, { label: 'Configuration' }]}
        stats={
          data
            ? [
                { label: 'Minimum score', value: `${data.settings.minimumScore}%` },
                { label: 'Requests a week', value: String(data.settings.weeklyRequestLimit) },
                { label: 'Requests expire', value: `${data.settings.requestExpiryDays} days` },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoMatchingAccess />
        ) : settings.isPending ? (
          <ConfigurationSkeleton />
        ) : settings.isError ? (
          <LoadErrorState
            title="We couldn’t load the matching rules"
            error={settings.error}
            onRetry={() => void settings.refetch()}
            isRetrying={settings.isFetching}
          />
        ) : (
          <ConfigurationEditor data={settings.data} />
        )}
      </PageContent>
    </>
  );
}

function ConfigurationEditor({ data }: { data: SettingsResponse }) {
  const { canManage } = useMatchingPermissions();
  const saved = data.settings;
  const [draft, setDraft] = useState(saved);
  const [fromServer, setFromServer] = useState<Record<string, string>>({});
  const save = useSaveMatchingSettings();

  const hasChanges = !sameSettings(draft, saved);
  const isDefault = sameSettings(draft, data.defaults);
  useUnsavedChangesWarning(hasChanges);
  const errors = { ...fromServer, ...settingsErrors(draft) };
  const isValid = Object.keys(settingsErrors(draft)).length === 0;

  const update: DraftUpdate = (change) => {
    setFromServer({});
    setDraft((current) => change(current));
  };

  const handleSave = () => {
    if (!isValid) {
      notify.warning({ title: 'Check the highlighted settings' });
      return;
    }
    save.mutate(draft, {
      onSuccess: (result) => {
        setDraft(result.settings);
        notify.success({
          title: 'Matching rules saved',
          description: 'Find partners uses them from now on.',
        });
      },
      onError: (error) => {
        setFromServer(serverErrors(error));
        notify.error({
          title: 'We couldn’t save the matching rules',
          description: 'Your changes are still here. Try again.',
        });
      },
    });
  };

  const lastChanged =
    data.updatedAt && data.updatedBy
      ? `Last changed by ${data.updatedBy.name} on ${formatDay(data.updatedAt)}.`
      : data.updatedAt
        ? `Last changed on ${formatDay(data.updatedAt)}.`
        : 'Using the default rules.';

  const sectionProps = { draft, update, errors, canManage };

  return (
    <>
      {!canManage ? (
        <Alert tone="info" title="You can view these rules" className="mb-5">
          Changing them needs the matching.manage permission. {lastChanged}
        </Alert>
      ) : null}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-5">
          <ScoreSection {...sectionProps} index={0} />
          <DiscoverSection {...sectionProps} index={1} />
          <RequestsSection {...sectionProps} index={2} />
          <FixedRulesSection index={3} />
        </div>
        <div className="min-w-0 xl:sticky xl:top-6 xl:-m-1 xl:max-h-[calc(100dvh-3rem)] xl:overflow-y-auto xl:overscroll-contain xl:p-1">
          <MatchChecker draft={draft} hasChanges={hasChanges} isDraftValid={isValid} index={1} />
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

function ConfigurationSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]" aria-busy>
      <div className="flex flex-col gap-5">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
          >
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-80 max-w-full" />
            <Skeleton className="h-3 w-full" />
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-12 w-full" />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}
