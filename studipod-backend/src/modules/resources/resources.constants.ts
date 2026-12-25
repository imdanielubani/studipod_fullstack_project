// Resource library: file rules, wire values, error codes and audit actions. Shared by the
// candidate routes (src/gateway/resources), the admin routes (src/modules/admin/resources),
// the seed and the worker.

const MB = 1024 * 1024;
const HOUR_MS = 60 * 60 * 1000;

export const RESOURCE_RULES = {
  maxBytes: 50 * MB,
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 1000,
  topicMax: 120,
  fileNameMax: 255,
  reportDetailsMax: 500,
  reasonMin: 3,
  reasonMax: 1000,
  noteMax: 500,
  searchMax: 100,
  pageSize: 20,
  maxPageSize: 50,
  /** How long the presigned PUT link works. */
  uploadLinkSeconds: 15 * 60,
  /** Unfinished uploads are deleted with their object after this long. */
  uploadLifetimeMs: 3 * HOUR_MS,
  /** Uploads one person can have started and not finished at once. */
  maxOpenUploads: 5,
  /** A download link works this long; the browser starts saving at once. */
  downloadLinkSeconds: 5 * 60,
  /** Candidates told per worker job when StudiPod adds a resource. */
  fanoutBatchSize: 500,
} as const;

/** The wire names of the file types, and how they are filtered. */
export const RESOURCE_FILE_TYPES = ['pdf', 'doc', 'docx', 'ppt', 'pptx'] as const;
export type ResourceFileTypeName = (typeof RESOURCE_FILE_TYPES)[number];

/** What the library's type filter offers: one choice per kind of document. */
export const RESOURCE_KINDS = ['pdf', 'word', 'powerpoint'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

export const KIND_TYPES: Readonly<Record<ResourceKind, readonly ResourceFileTypeName[]>> = {
  pdf: ['pdf'],
  word: ['doc', 'docx'],
  powerpoint: ['ppt', 'pptx'],
};

export const FILE_TYPE_TO_DB = {
  pdf: 'PDF',
  doc: 'DOC',
  docx: 'DOCX',
  ppt: 'PPT',
  pptx: 'PPTX',
} as const satisfies Record<ResourceFileTypeName, string>;

/** The content type each file type is stored and downloaded with. */
export const FILE_TYPE_CONTENT_TYPES: Readonly<Record<ResourceFileTypeName, string>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/** Where a resource came from: the StudiPod team (administrators) or a candidate. */
export const RESOURCE_SOURCES = ['studipod', 'community'] as const;
export type ResourceSource = (typeof RESOURCE_SOURCES)[number];

export const RESOURCE_SORTS = ['newest', 'downloads'] as const;
export type ResourceSort = (typeof RESOURCE_SORTS)[number];

export const RESOURCE_STATUSES = ['live', 'removed'] as const;
export type ResourceStatusName = (typeof RESOURCE_STATUSES)[number];

/** Report reasons offered on a resource (the same as for messages and groups). */
export const RESOURCE_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type ResourceReportReason = (typeof RESOURCE_REPORT_REASONS)[number];

export const RESOURCE_ERROR_CODES = {
  notFound: 'resources.not_found',
  emailNotVerified: 'resources.email_not_verified',
  filesUnavailable: 'resources.files_unavailable',
  fileTooLarge: 'resources.file_too_large',
  fileUnsupported: 'resources.file_unsupported',
  uploadNotFound: 'resources.upload_not_found',
  tooManyUploads: 'resources.too_many_uploads',
  notOwner: 'resources.not_owner',
  alreadyReported: 'resources.already_reported',
  ownResource: 'resources.own_resource',
  invalidState: 'resources.invalid_state',
  alreadyResolved: 'resources.already_resolved',
} as const;

export const RESOURCE_AUDIT = {
  added: 'admin.resources.added',
  updated: 'admin.resources.updated',
  removed: 'admin.resources.removed',
  restored: 'admin.resources.restored',
  reportResolved: 'admin.resources.report_resolved',
} as const;

/** The admin bell notices the library raises. */
export const RESOURCE_ADMIN_NOTICES = {
  added: 'resource.added',
  reported: 'resource.reported',
} as const;

/** Permissions of Content › Resource library. */
export const RESOURCE_PERMISSIONS = {
  view: 'resources.view',
  manage: 'resources.manage',
} as const;

/** The notification candidates get when StudiPod adds a resource for one of their exams. */
export const RESOURCE_NOTIFICATION_KEY = 'resource.added' as const;
