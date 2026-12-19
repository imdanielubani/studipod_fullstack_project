import { getApiBaseUrl } from '@/config/env';
import { sessionsSource, type SessionsSource } from '@/features/sessions/api';
import { ApiError } from '@/lib/api/api-error';

import { MESSAGES_ERROR_CODES, type MessagesApi } from './contract';
import { createHttpMessagesApi } from './http-messages-api';

export * from './contract';

/** Same rules as Sessions: mock, http, unavailable (production without an API) or sample. */
export type MessagesSource = SessionsSource;

export function messagesSource(): MessagesSource {
  return sessionsSource();
}

let messagesApiPromise: Promise<MessagesApi> | null = null;

/** For builds without an API URL: every call reports Messages as unavailable. */
export function createUnavailableMessagesApi(): MessagesApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: MESSAGES_ERROR_CODES.unavailable,
        message: 'Messages are not available yet.',
      }),
    );
  return {
    conversations: unavailable,
    unread: unavailable,
    start: unavailable,
    accept: unavailable,
    decline: unavailable,
    conversation: unavailable,
    messages: unavailable,
    send: unavailable,
    replyToStory: unavailable,
    sendFile: unavailable,
    edit: unavailable,
    deleteForEveryone: unavailable,
    react: unavailable,
    unreact: unavailable,
    read: unavailable,
    update: unavailable,
    deleteForMe: unavailable,
    restore: unavailable,
    search: unavailable,
    presenceSettings: unavailable,
    setPresenceSettings: unavailable,
    report: unavailable,
  };
}

async function createMessagesApi(): Promise<MessagesApi> {
  if (messagesSource() === 'mock') {
    const { createMockMessagesApi } = await import('./mock-messages-api');
    return createMockMessagesApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpMessagesApi(baseUrl) : createUnavailableMessagesApi();
}

/** The Messages API for this environment (created once per page load). */
export function loadMessagesApi(): Promise<MessagesApi> {
  messagesApiPromise ??= createMessagesApi().catch((error: unknown) => {
    messagesApiPromise = null;
    throw error;
  });
  return messagesApiPromise;
}
