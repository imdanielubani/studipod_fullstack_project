import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { ApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';

import {
  RESOURCE_ERROR_CODES,
  RESOURCE_FILE_TYPES,
  RESOURCE_KINDS,
  RESOURCE_SOURCES,
  RESOURCE_STATUSES,
  type DownloadLink,
  type LibraryQuery,
  type Resource,
  type ResourceOptions,
  type ResourcePage,
  type ResourcesApi,
  type UploadProgress,
  type UploadTicket,
} from './contract';

/** Resource library routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const RESOURCES_ENDPOINTS = {
  list: '/resources',
  options: '/resources/options',
  mine: '/resources/mine',
  uploads: '/resources/uploads',
  resource: (id: string) => `/resources/${encodeURIComponent(id)}`,
  download: (id: string) => `/resources/${encodeURIComponent(id)}/download`,
  report: (id: string) => `/resources/${encodeURIComponent(id)}/report`,
} as const;

/** Big files on slow connections take a while to reach storage. */
const PUT_TIMEOUT_MS = 30 * 60_000;

const isoDate = z.iso.datetime({ offset: true });
const namedRef = z.object({ id: z.string().min(1), name: z.string() });

export const resourceSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  description: z.string(),
  fileType: z.enum(RESOURCE_FILE_TYPES),
  kind: z.enum(RESOURCE_KINDS),
  sizeBytes: z.number().int().nonnegative(),
  exam: namedRef.nullable(),
  category: namedRef.nullable(),
  isWholeCategory: z.boolean(),
  topic: z.string().nullable(),
  source: z.enum(RESOURCE_SOURCES),
  uploader: z
    .object({ id: z.string().min(1), fullName: z.string(), photoUrl: z.string().nullable() })
    .nullable(),
  downloadCount: z.number().int().nonnegative(),
  status: z.enum(RESOURCE_STATUSES),
  createdAt: isoDate,
  editedAt: isoDate.nullable(),
  isMine: z.boolean(),
  isReported: z.boolean(),
}) satisfies z.ZodType<Resource>;

export const resourcePageSchema = z.object({
  items: z.array(resourceSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().positive(),
}) satisfies z.ZodType<ResourcePage>;

export const resourceOptionsSchema = z.object({
  exams: z.array(
    namedRef.extend({
      categoryId: z.string().nullable(),
      countryCode: z.string(),
      topics: z.array(z.string()),
    }),
  ),
  categories: z.array(namedRef),
  myExamIds: z.array(z.string()),
}) satisfies z.ZodType<ResourceOptions>;

const ticketSchema = z.object({
  id: z.string().min(1),
  uploadUrl: z.url(),
  contentType: z.string().min(1),
  fileType: z.enum(RESOURCE_FILE_TYPES),
  sizeBytes: z.number().int().positive(),
  expiresAt: isoDate,
}) satisfies z.ZodType<UploadTicket>;

const downloadSchema = z.object({
  url: z.url(),
  fileName: z.string(),
  expiresAt: isoDate,
  downloadCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<DownloadLink>;

/** `?search=…&examId=…&myExams=true&page=2`: only what differs from the defaults. */
export function librarySearch(query: LibraryQuery = {}): string {
  const params = new URLSearchParams();
  const search = query.search?.trim();
  if (search) params.set('search', search);
  if (query.examId) params.set('examId', query.examId);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.type) params.set('type', query.type);
  if (query.source) params.set('source', query.source);
  if (query.myExams) params.set('myExams', 'true');
  if (query.sort && query.sort !== 'newest') params.set('sort', query.sort);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const text = params.toString();
  return text ? `?${text}` : '';
}

/**
 * PUTs the file to the presigned link with XMLHttpRequest (the only browser API with upload
 * progress). Sends no cookies or token: the link alone is the permission.
 */
export function putToStorage(
  ticket: UploadTicket,
  file: Blob,
  { onProgress, signal }: UploadProgress = {},
): Promise<void> {
  return new Promise((resolve, reject) => {
    const aborted = () => new DOMException('The upload was cancelled.', 'AbortError');
    if (signal?.aborted) {
      reject(aborted());
      return;
    }
    const request = new XMLHttpRequest();
    request.open('PUT', ticket.uploadUrl);
    request.withCredentials = false;
    request.timeout = PUT_TIMEOUT_MS;
    request.setRequestHeader('Content-Type', ticket.contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    const fail = (status: number, message: string) =>
      reject(new ApiError({ status, code: RESOURCE_ERROR_CODES.uploadFailed, message }));
    request.onerror = () => fail(0, 'Could not reach storage.');
    request.ontimeout = () => fail(0, 'The upload timed out.');
    request.onabort = () => reject(aborted());
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(1);
        resolve();
      } else fail(request.status, `Storage answered ${request.status}.`);
    };
    signal?.addEventListener('abort', () => request.abort(), { once: true });
    request.send(file);
  });
}

export function createHttpResourcesApi(baseUrl: string): ResourcesApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );

  return {
    list: (query) => call(`${RESOURCES_ENDPOINTS.list}${librarySearch(query)}`, resourcePageSchema),
    options: () => call(RESOURCES_ENDPOINTS.options, resourceOptionsSchema),
    mine: (page) =>
      call(`${RESOURCES_ENDPOINTS.mine}${librarySearch({ page })}`, resourcePageSchema),
    detail: (id) => call(RESOURCES_ENDPOINTS.resource(id), resourceSchema),
    startUpload: (file) =>
      call(RESOURCES_ENDPOINTS.uploads, ticketSchema, { method: 'POST', body: file }),
    putFile: putToStorage,
    create: (resource) =>
      call(RESOURCES_ENDPOINTS.list, resourceSchema, { method: 'POST', body: resource }),
    update: (id, change) =>
      call(RESOURCES_ENDPOINTS.resource(id), resourceSchema, { method: 'PATCH', body: change }),
    remove: async (id) => {
      await call(RESOURCES_ENDPOINTS.resource(id), null, { method: 'DELETE' });
    },
    download: (id) => call(RESOURCES_ENDPOINTS.download(id), downloadSchema, { method: 'POST' }),
    report: async (id, report) => {
      await call(RESOURCES_ENDPOINTS.report(id), null, { method: 'POST', body: report });
    },
  };
}
