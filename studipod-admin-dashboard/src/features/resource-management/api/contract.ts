import { z } from 'zod';

/**
 * Content › Resource library. Implemented in studipod-backend under /api/v1/admin/resources.
 * Reading needs resources.view; adding, editing, removing, restoring and resolving reports
 * need resources.manage too and are written to the audit log. Files are private: downloads
 * are short-lived signed links the browser navigates to.
 */
const enc = encodeURIComponent;

export const RESOURCE_FILE_TYPES = ['pdf', 'doc', 'docx', 'ppt', 'pptx'] as const;
export type ResourceFileType = (typeof RESOURCE_FILE_TYPES)[number];

export const RESOURCE_KINDS = ['pdf', 'word', 'powerpoint'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

export const RESOURCE_STATUSES = ['live', 'removed'] as const;
export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];

/** The status tabs: every resource, one status, or those with an open report. */
export const RESOURCE_FILTERS = ['all', 'live', 'removed', 'reported'] as const;
export type ResourceFilter = (typeof RESOURCE_FILTERS)[number];

/** Who added it: the StudiPod team (admin) or a candidate (user). */
export const RESOURCE_SOURCE_FILTERS = ['admin', 'user'] as const;
export type ResourceSourceFilter = (typeof RESOURCE_SOURCE_FILTERS)[number];

export const RESOURCE_SORTS = ['newest', 'downloads'] as const;
export type ResourceSort = (typeof RESOURCE_SORTS)[number];

export const RESOURCE_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type ResourceReportReason = (typeof RESOURCE_REPORT_REASONS)[number];

/** Limits the backend applies. */
export const RESOURCE_LIMITS = {
  maxBytes: 50 * 1024 * 1024,
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 1000,
  reasonMin: 3,
  reasonMax: 1000,
  noteMax: 500,
  search: 100,
  pageSize: 20,
} as const;

/** The extensions a resource file may have, for the file picker. */
export const RESOURCE_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx';

/** Error codes the resource screens branch on. */
export const RESOURCE_ERROR_CODES = {
  notFound: 'resources.not_found',
  validation: 'VALIDATION_FAILED',
  invalidState: 'resources.invalid_state',
  alreadyResolved: 'resources.already_resolved',
  fileUnsupported: 'resources.file_unsupported',
  fileTooLarge: 'resources.file_too_large',
  uploadNotFound: 'resources.upload_not_found',
  tooManyUploads: 'resources.too_many_uploads',
  filesUnavailable: 'resources.files_unavailable',
} as const;

export type ResourceListQuery = {
  status: ResourceFilter;
  search: string;
  /** The uploader's name or email. */
  uploader: string;
  examId: string | null;
  categoryId: string | null;
  type: ResourceKind | null;
  source: ResourceSourceFilter | null;
  sort: ResourceSort;
  page: number;
};

export const DEFAULT_RESOURCE_QUERY: ResourceListQuery = {
  status: 'all',
  search: '',
  uploader: '',
  examId: null,
  categoryId: null,
  type: null,
  source: null,
  sort: 'newest',
  page: 1,
};

function listQuery(query: ResourceListQuery): string {
  const params = new URLSearchParams();
  const search = query.search.trim();
  const uploader = query.uploader.trim();
  if (search) params.set('search', search);
  if (uploader) params.set('uploader', uploader);
  if (query.status !== 'all') params.set('status', query.status);
  if (query.examId) params.set('examId', query.examId);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.type) params.set('type', query.type);
  if (query.source) params.set('source', query.source);
  if (query.sort !== 'newest') params.set('sort', query.sort);
  if (query.page > 1) params.set('page', String(query.page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

const pageQuery = (page: number) => (page > 1 ? `?page=${page}` : '');

export const RESOURCES_ENDPOINTS = {
  list: (query: ResourceListQuery) => `admin/resources${listQuery(query)}`,
  summary: 'admin/resources/summary',
  options: 'admin/resources/options',
  uploads: 'admin/resources/uploads',
  create: 'admin/resources',
  resource: (id: string) => `admin/resources/${enc(id)}`,
  downloaders: (id: string, page: number) =>
    `admin/resources/${enc(id)}/downloaders${pageQuery(page)}`,
  remove: (id: string) => `admin/resources/${enc(id)}/remove`,
  restore: (id: string) => `admin/resources/${enc(id)}/restore`,
  download: (id: string) => `admin/resources/${enc(id)}/download`,
  resolveReport: (id: string, reportId: string) =>
    `admin/resources/${enc(id)}/reports/${enc(reportId)}/resolve`,
} as const;

const iso = z.string();
const count = z.number().int().min(0);
const ref = z.object({ id: z.string(), name: z.string() });
const adminRef = z.object({ id: z.string(), fullName: z.string() });

export const resourcePersonSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  photoUrl: z.string().nullable(),
});
export type ResourcePerson = z.infer<typeof resourcePersonSchema>;

export const resourceRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  fileType: z.enum(RESOURCE_FILE_TYPES),
  kind: z.enum(RESOURCE_KINDS),
  sizeBytes: count,
  exam: ref.nullable(),
  category: ref.nullable(),
  isWholeCategory: z.boolean(),
  topic: z.string().nullable(),
  source: z.enum(['studipod', 'community']),
  /** Null: added by the StudiPod team. */
  uploader: resourcePersonSchema.nullable(),
  downloadCount: count,
  status: z.enum(RESOURCE_STATUSES),
  createdAt: iso,
  editedAt: iso.nullable(),
  uniqueDownloaders: count,
  openReports: count,
});
export type ResourceRow = z.infer<typeof resourceRowSchema>;

export const resourcePageSchema = z.object({
  items: z.array(resourceRowSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: count,
  totalPages: z.number().int().min(1),
  /** Per tab, with the other filters applied. */
  counts: z.object({ all: count, live: count, removed: count, reported: count }),
});
export type ResourcePage = z.infer<typeof resourcePageSchema>;

/** The Reported resources sidebar badge. */
export const resourcesSummarySchema = z.object({ openReports: count });
export type ResourcesSummary = z.infer<typeof resourcesSummarySchema>;

export const examOptionSchema = ref.extend({
  categoryId: z.string().nullable(),
  countryCode: z.string(),
  topics: z.array(z.string()),
});
export type ExamOption = z.infer<typeof examOptionSchema>;

export const resourceOptionsSchema = z.object({
  exams: z.array(examOptionSchema),
  categories: z.array(ref),
});
export type ResourceOptions = z.infer<typeof resourceOptionsSchema>;

export const resourceReportSchema = z.object({
  id: z.string(),
  reason: z.enum(RESOURCE_REPORT_REASONS),
  details: z.string().nullable(),
  status: z.enum(['open', 'resolved']),
  reporter: resourcePersonSchema,
  createdAt: iso,
  resolvedAt: iso.nullable(),
  resolutionNote: z.string().nullable(),
  resolvedBy: adminRef.nullable(),
});
export type ResourceReport = z.infer<typeof resourceReportSchema>;

export const resourceDetailSchema = resourceRowSchema.extend({
  file: z.object({ originalFileName: z.string(), contentType: z.string() }),
  uploaderCard: resourcePersonSchema
    .extend({ email: z.string(), status: z.string(), resourceCount: count })
    .nullable(),
  addedBy: adminRef.nullable(),
  removal: z
    .object({ removedAt: iso, reason: z.string(), removedBy: adminRef.nullable() })
    .nullable(),
  reports: z.array(resourceReportSchema),
});
export type ResourceDetail = z.infer<typeof resourceDetailSchema>;

export const downloaderPageSchema = z.object({
  items: z.array(
    z.object({
      user: resourcePersonSchema,
      downloads: count,
      firstDownloadedAt: iso,
      lastDownloadedAt: iso,
    }),
  ),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  /** Unique candidates. */
  total: count,
  totalPages: z.number().int().min(1),
  totalDownloads: count,
});
export type DownloaderPage = z.infer<typeof downloaderPageSchema>;

export const uploadTicketSchema = z.object({
  id: z.string(),
  uploadUrl: z.string(),
  contentType: z.string(),
  fileType: z.enum(RESOURCE_FILE_TYPES),
  sizeBytes: count,
  expiresAt: iso,
});
export type UploadTicket = z.infer<typeof uploadTicketSchema>;

export const downloadLinkSchema = z.object({
  url: z.string(),
  fileName: z.string(),
  expiresAt: iso,
  downloadCount: count,
});
export type DownloadLink = z.infer<typeof downloadLinkSchema>;

export type NewResourceInput = {
  uploadId: string;
  title: string;
  description?: string;
  /** Exactly one of examId and categoryId. */
  examId?: string;
  categoryId?: string;
  /** With an exam only: one of its topics. */
  topic?: string;
};

export type ResourceEdit = { title?: string; description?: string };

export interface ResourcesApi {
  getSummary(): Promise<ResourcesSummary>;
  getOptions(): Promise<ResourceOptions>;
  listResources(query: ResourceListQuery): Promise<ResourcePage>;
  getResource(id: string): Promise<ResourceDetail>;
  listDownloaders(id: string, page: number): Promise<DownloaderPage>;
  startUpload(file: {
    fileName: string;
    sizeBytes: number;
    contentType: string;
  }): Promise<UploadTicket>;
  /** Sends the file to storage (not the API), reporting progress from 0 to 1. */
  sendFile(ticket: UploadTicket, file: Blob, onProgress: (fraction: number) => void): Promise<void>;
  createResource(input: NewResourceInput): Promise<ResourceDetail>;
  updateResource(id: string, edit: ResourceEdit): Promise<ResourceDetail>;
  removeResource(id: string, reason: string): Promise<ResourceDetail>;
  restoreResource(id: string, reason: string): Promise<ResourceDetail>;
  /** A signed link that saves the file. Not counted as a candidate download. */
  downloadLink(id: string): Promise<DownloadLink>;
  resolveReport(id: string, reportId: string, note: string): Promise<ResourceDetail>;
}
