import type { HttpClient } from '@/services/http/http-client';

import {
  ACCOUNT_ENDPOINTS,
  accountProfileSchema,
  accountSessionsSchema,
  passwordChangedSchema,
  signedOutSessionsSchema,
  signInActivitySchema,
  type AccountApi,
} from './contract';

const PHOTO_UPLOAD_TIMEOUT_MS = 60_000;

/** AccountApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpAccountApi(http: HttpClient): AccountApi {
  return {
    getProfile: () =>
      http.request(ACCOUNT_ENDPOINTS.profile, {
        authenticated: true,
        schema: accountProfileSchema,
      }),
    updateProfile: (update) =>
      http.request(ACCOUNT_ENDPOINTS.profile, {
        method: 'PATCH',
        authenticated: true,
        body: update,
        schema: accountProfileSchema,
      }),
    listSessions: () =>
      http.request(ACCOUNT_ENDPOINTS.sessions, {
        authenticated: true,
        schema: accountSessionsSchema,
      }),
    signOutSession: (sessionId) =>
      http.request(ACCOUNT_ENDPOINTS.session(sessionId), {
        method: 'DELETE',
        authenticated: true,
      }),
    signOutOtherSessions: () =>
      http.request(ACCOUNT_ENDPOINTS.signOutOtherSessions, {
        method: 'POST',
        authenticated: true,
        schema: signedOutSessionsSchema,
      }),
    listSignInActivity: () =>
      http.request(ACCOUNT_ENDPOINTS.signInActivity, {
        authenticated: true,
        schema: signInActivitySchema,
      }),
    reportSignInEvent: (eventId) =>
      http.request(ACCOUNT_ENDPOINTS.reportSignInEvent(eventId), {
        method: 'POST',
        authenticated: true,
      }),
    changePassword: (input) =>
      http.request(ACCOUNT_ENDPOINTS.password, {
        method: 'POST',
        authenticated: true,
        body: input,
        schema: passwordChangedSchema,
      }),
    uploadPhoto: (photo) => {
      const form = new FormData();
      form.append('photo', photo, photo.name);
      return http.request(ACCOUNT_ENDPOINTS.photo, {
        method: 'PUT',
        authenticated: true,
        body: form,
        schema: accountProfileSchema,
        // Large photos on slow connections need longer than ordinary requests.
        timeoutMs: PHOTO_UPLOAD_TIMEOUT_MS,
      });
    },
    removePhoto: () =>
      http.request(ACCOUNT_ENDPOINTS.photo, { method: 'DELETE', authenticated: true }),
  };
}
