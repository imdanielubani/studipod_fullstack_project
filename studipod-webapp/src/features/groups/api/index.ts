import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { GROUPS_ERROR_CODES, type GroupsApi } from './contract';
import { createHttpGroupsApi } from './http-groups-api';

export * from './contract';

let groupsApiPromise: Promise<GroupsApi> | null = null;

/** For builds without an API URL: every call reports Groups as unavailable. */
export function createUnavailableGroupsApi(): GroupsApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: GROUPS_ERROR_CODES.unavailable,
        message: 'Groups are not available yet.',
      }),
    );
  return {
    mine: unavailable,
    discover: unavailable,
    invitations: unavailable,
    create: unavailable,
    accept: unavailable,
    decline: unavailable,
    detail: unavailable,
    update: unavailable,
    remove: unavailable,
    join: unavailable,
    leave: unavailable,
    invite: unavailable,
    cancelInvitation: unavailable,
    removeMember: unavailable,
    changeRole: unavailable,
    transfer: unavailable,
    report: unavailable,
  };
}

async function createGroupsApi(): Promise<GroupsApi> {
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpGroupsApi(baseUrl) : createUnavailableGroupsApi();
}

/** The Groups API for this environment (created once per page load). */
export function loadGroupsApi(): Promise<GroupsApi> {
  groupsApiPromise ??= createGroupsApi().catch((error: unknown) => {
    groupsApiPromise = null;
    throw error;
  });
  return groupsApiPromise;
}
