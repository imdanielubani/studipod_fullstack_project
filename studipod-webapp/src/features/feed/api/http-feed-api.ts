import { z } from 'zod';

import { renewSession, withAccessToken } from '@/features/authentication/api/session-request';
import { ApiError, CLIENT_ERROR_CODES, isApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';
import { useSessionStore } from '@/stores/session-store';

import {
  API_ASPECTS,
  API_AUDIENCES,
  API_POST_STATUSES,
  API_RELATIONSHIPS,
  type ApiComment,
  type ApiPerson,
  type ApiPost,
  type ApiUpload,
  type FeedApi,
  type UploadOptions,
} from './contract';
import { canGoDirect, putToStorage, uploadVideoDirect, type DirectTicket } from './direct-upload';

/** Feed routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const FEED_ENDPOINTS = {
  home: '/feed',
  newCount: '/feed/new',
  status: '/feed/status',
  uploads: '/feed/uploads',
  directUploads: '/feed/uploads/direct',
  completeDirectUpload: (id: string) => `/feed/uploads/direct/${encodeURIComponent(id)}/complete`,
  posts: '/feed/posts',
  reels: '/feed/reels',
  partnerReels: '/feed/reels/partners',
  saved: '/feed/saved',
  reports: '/feed/reports',
  mutes: '/feed/mutes',
  post: (id: string) => `/feed/posts/${encodeURIComponent(id)}`,
  like: (id: string) => `/feed/posts/${encodeURIComponent(id)}/like`,
  likes: (id: string) => `/feed/posts/${encodeURIComponent(id)}/likes`,
  save: (id: string) => `/feed/posts/${encodeURIComponent(id)}/save`,
  dismissal: (id: string) => `/feed/posts/${encodeURIComponent(id)}/dismissal`,
  shares: (id: string) => `/feed/posts/${encodeURIComponent(id)}/shares`,
  comments: (id: string) => `/feed/posts/${encodeURIComponent(id)}/comments`,
  seen: (id: string) => `/feed/reels/${encodeURIComponent(id)}/seen`,
  comment: (id: string) => `/feed/comments/${encodeURIComponent(id)}`,
  commentLike: (id: string) => `/feed/comments/${encodeURIComponent(id)}/like`,
  person: (id: string) => `/feed/people/${encodeURIComponent(id)}`,
  personPosts: (id: string) => `/feed/people/${encodeURIComponent(id)}/posts`,
  connections: (id: string) => `/feed/people/${encodeURIComponent(id)}/connections`,
  mute: (id: string) => `/feed/mutes/${encodeURIComponent(id)}`,
  unfollow: (id: string) => `/feed/unfollows/${encodeURIComponent(id)}`,
} as const;

/** Videos take longer than the usual 15 seconds to send. */
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

const isoDate = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();

const personSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  initials: z.string(),
  avatarUrl: z.string().nullable(),
  profession: z.string(),
  exam: z.string(),
  relationship: z.enum(API_RELATIONSHIPS),
}) satisfies z.ZodType<ApiPerson>;

const mediaSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['photo', 'video']),
  url: z.string().nullable(),
  posterUrl: z.string().nullable(),
  alt: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  durationSeconds: z.number().int().nullable(),
});

const videoSchema = z.object({
  url: z.string().nullable(),
  posterUrl: z.string().nullable(),
  contentType: z.string(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  durationSeconds: z.number().int().nonnegative(),
});

const commentSchema: z.ZodType<ApiComment> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    author: personSchema,
    text: z.string(),
    createdAt: isoDate,
    likeCount: count,
    isLiked: z.boolean(),
    isMine: z.boolean(),
    canDelete: z.boolean(),
    replies: z.array(commentSchema),
  }),
);

export const postSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['post', 'reel']),
  author: personSchema,
  caption: z.string(),
  media: z.array(mediaSchema),
  video: videoSchema.nullable(),
  aspect: z.enum(API_ASPECTS),
  audience: z.enum(API_AUDIENCES),
  exams: z.array(z.object({ id: z.string(), name: z.string() })),
  postedAt: isoDate,
  likeCount: count,
  isLiked: z.boolean(),
  likedBy: personSchema.nullable(),
  commentCount: count,
  shareCount: count,
  isSaved: z.boolean(),
  isEdited: z.boolean(),
  commentsOff: z.boolean(),
  isSeen: z.boolean(),
  status: z.enum(API_POST_STATUSES),
  moderation: z.object({ reason: z.string(), at: isoDate }).nullable(),
  previewComments: z.array(commentSchema),
}) satisfies z.ZodType<ApiPost>;

const pageSchema = z.object({ items: z.array(postSchema), nextCursor: z.string().nullable() });

const uploadSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['photo', 'video']),
  url: z.string().nullable(),
  posterUrl: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  durationSeconds: z.number().int().nullable(),
  sizeBytes: count,
}) satisfies z.ZodType<ApiUpload>;

const directTicketSchema = z.object({
  id: z.string().min(1),
  uploadUrl: z.url({ protocol: /^https?$/ }),
  contentType: z.string().min(1),
  expiresAt: isoDate,
}) satisfies z.ZodType<DirectTicket>;

/** Checking a video already in storage reads a little of it; allow more than 15 seconds. */
const COMPLETE_TIMEOUT_MS = 60_000;

const statusSchema = z.object({
  canPost: z.boolean(),
  reason: z.enum(['emailNotVerified', 'paused']).nullable(),
  pausedUntil: isoDate.nullable(),
  exams: z.array(z.object({ id: z.string(), name: z.string() })),
});

const profileSchema = z.object({
  person: personSchema,
  postCount: count,
  followerCount: count,
  followingCount: count,
  hasUnseenReel: z.boolean(),
  isMuted: z.boolean(),
  isUnfollowed: z.boolean(),
  followedBy: z.array(personSchema),
  followedByCount: count,
  joinedAt: z.string().default(''),
});

const likeSchema = z.object({ isLiked: z.boolean(), likeCount: count });
const cursorQuery = (cursor?: string) => (cursor ? `?cursor=${encodeURIComponent(cursor)}` : '');

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.array(z.object({ field: z.string(), issue: z.string() })).optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  }),
});

/**
 * Sends one file with XMLHttpRequest, the only browser API that reports upload progress.
 * Same headers and errors as apiRequest.
 */
function sendWithProgress(
  baseUrl: string,
  form: FormData,
  accessToken: string | undefined,
  options: UploadOptions,
): Promise<ApiUpload> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const requestId = crypto.randomUUID();
    request.open('POST', `${baseUrl}${FEED_ENDPOINTS.uploads}`);
    request.withCredentials = true;
    request.timeout = UPLOAD_TIMEOUT_MS;
    request.setRequestHeader('Accept', 'application/json');
    request.setRequestHeader('X-Request-Id', requestId);
    if (accessToken) request.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(event.loaded / event.total);
    };
    // Every byte is sent; the server now checks and saves the file.
    request.upload.onload = () => options.onSent?.();
    const fail = (code: string, message: string) =>
      reject(new ApiError({ status: 0, code, message, requestId }));
    request.onerror = () => fail(CLIENT_ERROR_CODES.network, 'Could not reach the server.');
    request.ontimeout = () => fail(CLIENT_ERROR_CODES.timeout, 'The request timed out.');
    request.onabort = () => reject(new DOMException('The upload was cancelled.', 'AbortError'));
    request.onload = () => {
      let payload: unknown;
      try {
        payload = JSON.parse(request.responseText) as unknown;
      } catch {
        payload = undefined;
      }
      if (request.status >= 200 && request.status < 300) {
        const parsed = z.object({ data: uploadSchema }).safeParse(payload);
        if (parsed.success) resolve(parsed.data.data);
        else fail(CLIENT_ERROR_CODES.invalidResponse, 'The server sent an unexpected response.');
        return;
      }
      const envelope = errorSchema.safeParse(payload);
      reject(
        new ApiError({
          status: request.status,
          code: envelope.success ? envelope.data.error.code : CLIENT_ERROR_CODES.invalidResponse,
          message: envelope.success
            ? envelope.data.error.message
            : `The server answered ${request.status}.`,
          requestId: envelope.success ? (envelope.data.error.requestId ?? requestId) : requestId,
          fieldErrors: envelope.success ? (envelope.data.error.details ?? []) : [],
          meta: envelope.success ? (envelope.data.error.meta ?? {}) : {},
        }),
      );
    };
    options.signal?.addEventListener('abort', () => request.abort(), { once: true });
    request.send(form);
  });
}

export function createHttpFeedApi(baseUrl: string): FeedApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown } = {},
  ): Promise<T> =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );
  const none = async (
    path: string,
    method: 'POST' | 'PUT' | 'DELETE',
    body?: unknown,
  ): Promise<void> => {
    await call(path, null, { method, ...(body === undefined ? {} : { body }) });
  };

  /** POST /feed/uploads: the file through the API, with its progress. */
  const uploadThroughServer = async (
    file: Blob,
    name: string,
    options: UploadOptions,
  ): Promise<ApiUpload> => {
    const form = new FormData();
    form.append('file', file, name);
    if (options.poster) form.append('poster', options.poster, 'cover.jpg');
    try {
      return await sendWithProgress(
        baseUrl,
        form,
        useSessionStore.getState().session?.accessToken,
        options,
      );
    } catch (error: unknown) {
      if (!isApiError(error) || error.status !== 401) throw error;
      const session = await renewSession(baseUrl);
      return sendWithProgress(baseUrl, form, session.accessToken, options);
    }
  };

  return {
    home: (cursor) => call(`${FEED_ENDPOINTS.home}${cursorQuery(cursor)}`, pageSchema),
    newCount: (since) =>
      call(`${FEED_ENDPOINTS.newCount}?since=${encodeURIComponent(since)}`, z.object({ count })),
    status: () => call(FEED_ENDPOINTS.status, statusSchema),
    post: (id) => call(FEED_ENDPOINTS.post(id), postSchema),
    reels: (tab, cursor) => {
      const params = new URLSearchParams({ tab });
      if (cursor) params.set('cursor', cursor);
      return call(`${FEED_ENDPOINTS.reels}?${params.toString()}`, pageSchema);
    },
    partnerReels: () =>
      call(
        FEED_ENDPOINTS.partnerReels,
        z.object({
          mine: z.array(postSchema),
          groups: z.array(
            z.object({ person: personSchema, reels: z.array(postSchema), hasUnseen: z.boolean() }),
          ),
        }),
      ),
    saved: (cursor) => call(`${FEED_ENDPOINTS.saved}${cursorQuery(cursor)}`, pageSchema),
    profile: (personId) => call(FEED_ENDPOINTS.person(personId), profileSchema),
    personPosts: (personId, cursor) =>
      call(`${FEED_ENDPOINTS.personPosts(personId)}${cursorQuery(cursor)}`, pageSchema),
    connections: (personId, kind, page = 1) =>
      call(
        `${FEED_ENDPOINTS.connections(personId)}?kind=${kind}&page=${page}`,
        z.object({ items: z.array(personSchema), total: count, page: count, pageSize: count }),
      ),
    upload: (file, name, options = {}) => {
      const throughServer = () => uploadThroughServer(file, name, options);
      if (!canGoDirect(file)) return throughServer();
      return uploadVideoDirect(file, name, options, {
        start: (input, signal) =>
          withAccessToken(baseUrl, (accessToken) =>
            apiRequest(baseUrl, FEED_ENDPOINTS.directUploads, {
              method: 'POST',
              body: input,
              schema: directTicketSchema,
              accessToken,
              ...(signal ? { signal } : {}),
            }),
          ),
        put: putToStorage,
        complete: (id, poster, signal) => {
          let body: FormData | undefined;
          if (poster) {
            body = new FormData();
            body.append('poster', poster, 'cover.jpg');
          }
          return withAccessToken(baseUrl, (accessToken) =>
            apiRequest(baseUrl, FEED_ENDPOINTS.completeDirectUpload(id), {
              method: 'POST',
              ...(body ? { body } : {}),
              schema: uploadSchema,
              accessToken,
              timeoutMs: COMPLETE_TIMEOUT_MS,
              ...(signal ? { signal } : {}),
            }),
          );
        },
        throughServer,
      });
    },
    createPost: (input) => call(FEED_ENDPOINTS.posts, postSchema, { method: 'POST', body: input }),
    createReel: (input) => call(FEED_ENDPOINTS.reels, postSchema, { method: 'POST', body: input }),
    updatePost: (id, changes) =>
      call(FEED_ENDPOINTS.post(id), postSchema, { method: 'PATCH', body: changes }),
    deletePost: (id) => none(FEED_ENDPOINTS.post(id), 'DELETE'),
    like: (id, isLiked) =>
      call(FEED_ENDPOINTS.like(id), likeSchema, { method: isLiked ? 'PUT' : 'DELETE' }),
    likers: (id, cursor) =>
      call(
        `${FEED_ENDPOINTS.likes(id)}${cursorQuery(cursor)}`,
        z.object({ items: z.array(personSchema), nextCursor: z.string().nullable(), total: count }),
      ),
    save: (id, isSaved) =>
      call(FEED_ENDPOINTS.save(id), z.object({ isSaved: z.boolean() }), {
        method: isSaved ? 'PUT' : 'DELETE',
      }),
    dismiss: (id, kind) => none(FEED_ENDPOINTS.dismissal(id), 'PUT', { kind }),
    undismiss: (id) => none(FEED_ENDPOINTS.dismissal(id), 'DELETE'),
    share: (id) =>
      call(FEED_ENDPOINTS.shares(id), z.object({ shareCount: count }), { method: 'POST' }),
    seen: (id) => none(FEED_ENDPOINTS.seen(id), 'PUT'),
    comments: (postId, cursor) =>
      call(
        `${FEED_ENDPOINTS.comments(postId)}${cursorQuery(cursor)}`,
        z.object({
          items: z.array(commentSchema),
          nextCursor: z.string().nullable(),
          total: count,
        }),
      ),
    addComment: (postId, text, parentId) =>
      call(FEED_ENDPOINTS.comments(postId), commentSchema, {
        method: 'POST',
        body: parentId ? { text, parentId } : { text },
      }),
    deleteComment: (commentId) => none(FEED_ENDPOINTS.comment(commentId), 'DELETE'),
    likeComment: (commentId, isLiked) =>
      call(FEED_ENDPOINTS.commentLike(commentId), likeSchema, {
        method: isLiked ? 'PUT' : 'DELETE',
      }),
    report: (input) => none(FEED_ENDPOINTS.reports, 'POST', input),
    mutes: () =>
      call(
        FEED_ENDPOINTS.mutes,
        z.object({ items: z.array(personSchema.extend({ mutedAt: isoDate })) }),
      ),
    mute: (personId, isMuted) => none(FEED_ENDPOINTS.mute(personId), isMuted ? 'PUT' : 'DELETE'),
    unfollow: (personId, isUnfollowed) =>
      none(FEED_ENDPOINTS.unfollow(personId), isUnfollowed ? 'PUT' : 'DELETE'),
  };
}
