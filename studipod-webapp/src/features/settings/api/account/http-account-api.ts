import { z } from 'zod';

import { signInWithApple } from '@/features/authentication/api/firebase-sign-in';
import { signInWithGoogle } from '@/features/authentication/api/google-sign-in';
import { candidateSchema, withAccessToken } from '@/features/authentication/api/session-request';
import type { SsoProvider } from '@/features/authentication/api/contract';
import { apiRequest } from '@/lib/api/http-client';
import { DATE_FORMATS, WEEK_STARTS } from '@/lib/utilities/date-preferences';
import { useSessionStore } from '@/stores/session-store';

import { visibleSignInProviders } from '../../lib/sign-in-rows';

import {
  CALENDAR_PROVIDERS,
  DATA_EXPORT_STATES,
  type Account,
  type CalendarConnection,
  type CalendarProvider,
  type AccountApi,
  type AccountPreferences,
  type DataExport,
  type DeviceSession,
  type PendingEmail,
  type RecoveryCodes,
  type SignInMethods,
  type TwoStepEnabled,
  type TwoStepSetup,
  type TwoStepStatus,
} from './contract';

/** Account settings routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const ACCOUNT_ENDPOINTS = {
  account: '/account',
  emailChange: '/account/email-change',
  resendEmailChange: '/account/email-change/resend',
  confirmEmailChange: '/account/email-change/confirm',
  password: '/account/password',
  forgotPassword: '/auth/password/forgot',
  sessions: '/account/sessions',
  session: (id: string) => `/account/sessions/${encodeURIComponent(id)}`,
  signOutOthers: '/account/sessions/sign-out-others',
  signInMethods: '/account/sign-in-methods',
  link: (provider: SsoProvider) => `/account/sign-in-methods/${provider}`,
  identity: (id: string) => `/account/sign-in-methods/${encodeURIComponent(id)}`,
  dataExport: '/account/data-export',
  twoStep: '/account/two-step',
  twoStepSetup: '/account/two-step/setup',
  twoStepConfirm: '/account/two-step/setup/confirm',
  recoveryCodes: '/account/two-step/recovery-codes',
  twoStepDisable: '/account/two-step/disable',
  preferences: '/account/preferences',
  consent: '/account/preferences/consent',
  calendarConnections: '/calendar/connections',
  calendarConnect: (provider: CalendarProvider) => `/calendar/${provider}/connect`,
  calendar: (provider: CalendarProvider, removeEvents: boolean) =>
    `/calendar/${provider}?removeEvents=${removeEvents ? 'true' : 'false'}`,
} as const;

const iso = z.iso.datetime({ offset: true });

const pendingEmailSchema: z.ZodType<PendingEmail> = z.object({
  email: z.string(),
  sentAt: iso,
  expiresAt: iso,
  resendAvailableAt: iso,
});

export const accountSchema: z.ZodType<Account> = z.object({
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  mobile: z.string().nullable(),
  homeCountry: z.string().nullable(),
  pendingEmail: pendingEmailSchema.nullable(),
  hasPassword: z.boolean(),
  passwordChangedAt: iso.nullable(),
  candidate: candidateSchema,
});

const deviceSchema: z.ZodType<DeviceSession> = z.object({
  id: z.string().min(1),
  device: z.string(),
  kind: z.enum(['DESKTOP', 'MOBILE', 'TABLET']),
  location: z.string().nullable(),
  signedInAt: iso,
  lastActiveAt: iso,
  isActiveNow: z.boolean(),
  isCurrent: z.boolean(),
});

const linkedSchema = z.object({
  id: z.string().min(1),
  provider: z.enum(['google', 'apple']),
  email: z.string(),
  linkedAt: iso,
  lastUsedAt: iso,
});

export const signInMethodsSchema: z.ZodType<SignInMethods> = z
  .object({
    email: z.string(),
    hasPassword: z.boolean(),
    linked: z.array(linkedSchema),
    // Older API versions don't say which rows to show: the same rule, worked out here.
    providers: z.array(z.enum(['google', 'apple'])).optional(),
  })
  .transform((methods) => ({
    ...methods,
    providers: methods.providers ?? visibleSignInProviders(methods.linked),
  }));

export const calendarConnectionSchema: z.ZodType<CalendarConnection> = z.object({
  provider: z.enum(CALENDAR_PROVIDERS),
  available: z.boolean(),
  status: z.enum(['not_connected', 'connected', 'broken']),
  accountEmail: z.string().nullable(),
  connectedAt: iso.nullable(),
  lastSyncedAt: iso.nullable(),
  problem: z.enum(['revoked']).nullable(),
});

export const accountPreferencesSchema: z.ZodType<AccountPreferences> = z.object({
  language: z.literal('en-GB'),
  timeFormat: z.enum(['12h', '24h']),
  dateFormat: z.enum(DATE_FORMATS),
  weekStart: z.enum(WEEK_STARTS),
  // Older API versions don't send the second timezone: read as none.
  secondTimeZone: z.string().min(1).nullable().default(null),
  updatedAt: iso.nullable(),
  // Older API versions don't send the cookie choices: read as not chosen yet.
  cookies: z.object({ preferences: z.boolean(), analytics: z.boolean() }).nullable().default(null),
  consentUpdatedAt: iso.nullable().default(null),
});

const calendarConnectSchema = z.object({ authorizeUrl: z.url(), expiresAt: iso });

export const dataExportSchema: z.ZodType<DataExport> = z.object({
  status: z.enum(DATA_EXPORT_STATES),
  requestedAt: iso.nullable(),
  readyAt: iso.nullable(),
  expiresAt: iso.nullable(),
  sizeBytes: z.number().int().nonnegative().nullable(),
  nextRequestAt: iso.nullable(),
  download: z.object({ url: z.url(), expiresAt: iso }).nullable(),
});

export const twoStepStatusSchema: z.ZodType<TwoStepStatus> = z.object({
  enabled: z.boolean(),
  enabledAt: iso.nullable(),
  recoveryCodesLeft: z.number().int().nonnegative(),
});

const twoStepSetupSchema: z.ZodType<TwoStepSetup> = z.object({
  secret: z.string().regex(/^[A-Z2-7]+$/),
  otpauthUri: z.string().startsWith('otpauth://totp/'),
  expiresAt: iso,
});

const recoveryCodesSchema: z.ZodType<RecoveryCodes> = z.object({
  recoveryCodes: z.array(z.string().min(1)),
  generatedAt: iso,
});

const twoStepEnabledSchema: z.ZodType<TwoStepEnabled> = z.object({
  recoveryCodes: z.array(z.string().min(1)),
  generatedAt: iso,
  enabledAt: iso,
});

/** Opens a provider's pop-up and returns what the API verifies (the same as log in). */
export type ProviderProof = (provider: SsoProvider, signal: AbortSignal) => Promise<string>;

const PROVIDER_PROOF: ProviderProof = (provider, signal) =>
  provider === 'google' ? signInWithGoogle(signal) : signInWithApple(signal);

export function createHttpAccountApi(
  baseUrl: string,
  proof: ProviderProof = PROVIDER_PROOF,
): AccountApi {
  const send = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { schema, accessToken, ...options }),
    ) as Promise<T>;

  return {
    getAccount: () => send(ACCOUNT_ENDPOINTS.account, accountSchema),
    updateAccount: (change) =>
      send(ACCOUNT_ENDPOINTS.account, accountSchema, { method: 'PATCH', body: change }),
    requestEmailChange: (input) =>
      send(ACCOUNT_ENDPOINTS.emailChange, pendingEmailSchema, { method: 'POST', body: input }),
    resendEmailChange: () =>
      send(ACCOUNT_ENDPOINTS.resendEmailChange, pendingEmailSchema, { method: 'POST' }),
    cancelEmailChange: () => send(ACCOUNT_ENDPOINTS.emailChange, null, { method: 'DELETE' }),
    // Works signed out too; a signed-in device sends its token so it stays logged in.
    confirmEmailChange: (token) =>
      apiRequest(baseUrl, ACCOUNT_ENDPOINTS.confirmEmailChange, {
        method: 'POST',
        schema: z.object({ email: z.string(), sessionsEnded: z.number() }),
        body: { token },
        accessToken: useSessionStore.getState().session?.accessToken,
      }),
    changePassword: (input) =>
      send(
        ACCOUNT_ENDPOINTS.password,
        z.object({ passwordChangedAt: iso, sessionsEnded: z.number() }),
        { method: 'POST', body: input },
      ),
    sendSetPasswordLink: (email) =>
      apiRequest(baseUrl, ACCOUNT_ENDPOINTS.forgotPassword, {
        method: 'POST',
        schema: null,
        body: { email },
      }),
    listDevices: () => send(ACCOUNT_ENDPOINTS.sessions, z.array(deviceSchema)),
    logOutDevice: (id) => send(ACCOUNT_ENDPOINTS.session(id), null, { method: 'DELETE' }),
    logOutOtherDevices: () =>
      send(ACCOUNT_ENDPOINTS.signOutOthers, z.object({ ended: z.number() }), { method: 'POST' }),
    signInMethods: () => send(ACCOUNT_ENDPOINTS.signInMethods, signInMethodsSchema),
    connect: async (provider, signal) => {
      const token = await proof(provider, signal);
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return send(ACCOUNT_ENDPOINTS.link(provider), signInMethodsSchema, {
        method: 'POST',
        body: provider === 'google' ? { code: token } : { idToken: token },
      });
    },
    disconnect: (id) =>
      send(ACCOUNT_ENDPOINTS.identity(id), signInMethodsSchema, { method: 'DELETE' }),
    dataExport: () => send(ACCOUNT_ENDPOINTS.dataExport, dataExportSchema),
    requestDataExport: () =>
      send(ACCOUNT_ENDPOINTS.dataExport, dataExportSchema, { method: 'POST' }),
    twoStepStatus: () => send(ACCOUNT_ENDPOINTS.twoStep, twoStepStatusSchema),
    startTwoStepSetup: () =>
      send(ACCOUNT_ENDPOINTS.twoStepSetup, twoStepSetupSchema, { method: 'POST' }),
    confirmTwoStepSetup: (code) =>
      send(ACCOUNT_ENDPOINTS.twoStepConfirm, twoStepEnabledSchema, {
        method: 'POST',
        body: { code },
      }),
    regenerateRecoveryCodes: (proof) =>
      send(ACCOUNT_ENDPOINTS.recoveryCodes, recoveryCodesSchema, { method: 'POST', body: proof }),
    turnOffTwoStep: (proof) =>
      send(ACCOUNT_ENDPOINTS.twoStepDisable, twoStepStatusSchema, { method: 'POST', body: proof }),
    calendarConnections: () =>
      send(ACCOUNT_ENDPOINTS.calendarConnections, z.array(calendarConnectionSchema)),
    // The answer also sets a short-lived cookie that ties the provider's reply to this browser.
    connectCalendar: async (provider, returnTo) => {
      const started = await send(
        ACCOUNT_ENDPOINTS.calendarConnect(provider),
        calendarConnectSchema,
        {
          method: 'POST',
          body: { returnTo },
        },
      );
      return { kind: 'redirect', authorizeUrl: started.authorizeUrl };
    },
    preferences: () => send(ACCOUNT_ENDPOINTS.preferences, accountPreferencesSchema),
    updatePreferences: (change) =>
      send(ACCOUNT_ENDPOINTS.preferences, accountPreferencesSchema, {
        method: 'PATCH',
        body: change,
      }),
    saveCookieChoices: (choices, source) =>
      send(ACCOUNT_ENDPOINTS.consent, accountPreferencesSchema, {
        method: 'PUT',
        body: { ...choices, source },
      }),
    disconnectCalendar: (provider, removeEvents) =>
      send(ACCOUNT_ENDPOINTS.calendar(provider, removeEvents), calendarConnectionSchema, {
        method: 'DELETE',
      }),
  };
}
