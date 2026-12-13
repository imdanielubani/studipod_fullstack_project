import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { GroupsApi } from './contract';
import { createHttpGroupsApi } from './http-groups-api';

export * from './contract';

let groupsApiPromise: Promise<GroupsApi> | null = null;

async function createGroupsApi(): Promise<GroupsApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockGroupsApi } = await import('./mock-groups-api');
    return createMockGroupsApi();
  }
  return createHttpGroupsApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The study groups API for this environment (created once per page load). */
export function loadGroupsApi(): Promise<GroupsApi> {
  groupsApiPromise ??= createGroupsApi().catch((error: unknown) => {
    groupsApiPromise = null;
    throw error;
  });
  return groupsApiPromise;
}
