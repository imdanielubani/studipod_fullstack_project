'use client';

import { Filter } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { SelectField } from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';

import {
  NO_FILTERS,
  PLANS,
  type Option,
  type Plan,
  type UserFilters,
  type UserStatus,
  type UserTab,
} from '../../api/contract';
import { useUserFilterOptions, useUserList } from '../../api/queries';
import { PLAN_LABELS, STATUS_LABELS, plural } from '../../lib/format';

/** Statuses a listed account can have (deactivated accounts aren't listed). */
const FILTER_STATUSES: ReadonlyArray<UserStatus> = [
  'active',
  'pending',
  'suspended',
  'blocked',
  'deactivation-requested',
];

const withAny = (any: string, options: ReadonlyArray<Option>) => [
  { value: '', label: any },
  ...options,
];

/**
 * Filter users: six choices that apply to the tab you're on. The button shows how
 * many users the choices match before they're applied.
 */
export function FiltersDialog({
  tab,
  search,
  value,
  onApply,
  onClose,
}: {
  tab: UserTab;
  search: string;
  value: UserFilters;
  onApply: (filters: UserFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<UserFilters>(value);
  const options = useUserFilterOptions();
  const preview = useUserList({ tab, search, filters: draft, page: 1 });
  const set = <K extends keyof UserFilters>(key: K, next: UserFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: next }));
  const isLoadingOptions = options.isPending;
  // Clear all stays inactive until a filter is chosen.
  const hasFilters = Object.values(draft).some((value) => value !== null);
  const total = preview.isPlaceholderData ? null : (preview.data?.total ?? null);

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Filter}
      tone="neutral"
      size="wide"
      title="Filter users"
      description="Filters apply to the tab you’re on."
      onSubmit={() => onApply(draft)}
      footer={
        <>
          <Button variant="ghost" disabled={!hasFilters} onClick={() => setDraft(NO_FILTERS)}>
            Clear all
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={preview.isFetching && total === null}
            loadingLabel="Counting…"
          >
            {total === null ? 'Show users' : `Show ${plural(total, 'user')}`}
          </Button>
        </>
      }
      footerClassName="max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2"
    >
      <div className="grid grid-cols-2 gap-4">
        <SelectField
          label="Country"
          options={withAny('Any country', options.data?.countries ?? [])}
          value={draft.country ?? ''}
          onChange={(next) => set('country', next || null)}
          disabled={isLoadingOptions}
        />
        <SelectField
          label="Examination"
          options={withAny('Any examination', options.data?.exams ?? [])}
          value={draft.exam ?? ''}
          onChange={(next) => set('exam', next || null)}
          disabled={isLoadingOptions}
        />
        <SelectField
          label="Subscription"
          options={withAny(
            'Any subscription',
            PLANS.map((plan) => ({ value: plan, label: PLAN_LABELS[plan] })),
          )}
          value={draft.plan ?? ''}
          onChange={(next) => set('plan', (next || null) as Plan | null)}
        />
        <SelectField
          label="Status"
          options={withAny(
            'Any status',
            FILTER_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
          )}
          value={draft.status ?? ''}
          onChange={(next) => set('status', (next || null) as UserStatus | null)}
        />
        <SelectField
          label="Profession"
          options={withAny('Any profession', options.data?.professions ?? [])}
          value={draft.profession ?? ''}
          onChange={(next) => set('profession', next || null)}
          disabled={isLoadingOptions}
        />
        <SelectField
          label="Educational level"
          options={withAny('Any level', options.data?.educationLevels ?? [])}
          value={draft.educationLevel ?? ''}
          onChange={(next) => set('educationLevel', next || null)}
          disabled={isLoadingOptions}
        />
      </div>
    </DialogFrame>
  );
}
