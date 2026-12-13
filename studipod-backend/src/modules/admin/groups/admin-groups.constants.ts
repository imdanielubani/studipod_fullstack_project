import { GROUP_STATUSES, GROUP_VISIBILITIES } from '../../groups/groups.constants';

export const ADMIN_GROUP_FILTERS = ['all', ...GROUP_STATUSES] as const;
export type AdminGroupFilter = (typeof ADMIN_GROUP_FILTERS)[number];

export const ADMIN_GROUP_VISIBILITIES = GROUP_VISIBILITIES;

export const ADMIN_GROUPS_ERROR_CODES = {
  invalidState: 'admin_groups.invalid_state',
  /** The group report was already resolved. */
  alreadyResolved: 'admin_groups.already_resolved',
} as const;
