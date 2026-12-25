import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { AdministratorsApi, InvitationsApi } from './contract';
import { createHttpAdministratorsApi, createHttpInvitationsApi } from './http-administrators-api';

export * from './contract';

let administratorsApiPromise: Promise<AdministratorsApi> | null = null;
let invitationsApiPromise: Promise<InvitationsApi> | null = null;

async function createAdministratorsApi(): Promise<AdministratorsApi> {
  return createHttpAdministratorsApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

async function createInvitationsApi(): Promise<InvitationsApi> {
  return createHttpInvitationsApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The administrators API for this environment (created once per page load). */
export function loadAdministratorsApi(): Promise<AdministratorsApi> {
  administratorsApiPromise ??= createAdministratorsApi().catch((error: unknown) => {
    administratorsApiPromise = null;
    throw error;
  });
  return administratorsApiPromise;
}

/** The public invitation API (accepting an invitation, signed out). */
export function loadInvitationsApi(): Promise<InvitationsApi> {
  invitationsApiPromise ??= createInvitationsApi().catch((error: unknown) => {
    invitationsApiPromise = null;
    throw error;
  });
  return invitationsApiPromise;
}
