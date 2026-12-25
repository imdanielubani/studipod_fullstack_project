import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { GroupsApi } from './contract';
import { createHttpGroupsApi } from './http-groups-api';

export * from './contract';

let groupsApiPromise: Promise<GroupsApi> | null = null;

async function createGroupsApi(): Promise<GroupsApi> {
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
