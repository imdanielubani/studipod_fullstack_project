import { getApiBaseUrl } from '@/config/env';
import { sessionsSource, type SessionsSource } from '@/features/sessions/api';
import { ApiError } from '@/lib/api/api-error';

import { GROUPS_ERROR_CODES, type GroupsApi } from './contract';
import { createHttpGroupsApi } from './http-groups-api';

export * from './contract';

/**
 * Same rules as Sessions and Messages: `mock` (development with NEXT_PUBLIC_AUTH_MOCK=true),
 * `http` (NEXT_PUBLIC_API_URL), `unavailable` (a production build without an API) or
 * `sample` (development and tests without an API: the mock's seeded groups, answering at once).
 */
export type GroupsSource = SessionsSource;

export function groupsSource(): GroupsSource {
  return sessionsSource();
}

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
  const source = groupsSource();
  // NODE_ENV is inlined at build time: production bundles never reach the mock or sample.
  if (source === 'mock' || source === 'sample') {
    const { createMockGroupsApi } = await import('./mock-groups-api');
    return createMockGroupsApi({ latencyMs: source === 'mock' ? 300 : 0 });
  }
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
