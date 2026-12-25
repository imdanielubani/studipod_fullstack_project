/**
 * Resource library API (studipod-backend `/v1/resources`): study documents (PDF, Word,
 * PowerPoint) for an exam or a whole exam category, from the StudiPod team and from
 * candidates. Every live resource is visible to every signed-in candidate. Files are private
 * and reached only through short-lived signed links. Times are ISO 8601 UTC strings.
 */

export const RESOURCE_FILE_TYPES = ['pdf', 'doc', 'docx', 'ppt', 'pptx'] as const;
export type ResourceFileType = (typeof RESOURCE_FILE_TYPES)[number];

/** For the type icon and the Type filter: Word is .doc and .docx, PowerPoint .ppt and .pptx. */
export const RESOURCE_KINDS = ['pdf', 'word', 'powerpoint'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

/** studipod: added by the StudiPod team; community: added by candidates. */
export const RESOURCE_SOURCES = ['studipod', 'community'] as const;
export type ResourceSource = (typeof RESOURCE_SOURCES)[number];

export const RESOURCE_SORTS = ['newest', 'downloads'] as const;
export type ResourceSort = (typeof RESOURCE_SORTS)[number];

/** Removed by StudiPod: only its uploader sees it (in My uploads), and can't download it. */
export const RESOURCE_STATUSES = ['live', 'removed'] as const;
export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];

export const RESOURCE_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type ResourceReportReason = (typeof RESOURCE_REPORT_REASONS)[number];

export const RESOURCE_RULES = {
  maxBytes: 50 * 1024 * 1024,
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 1000,
  reportDetailsMax: 500,
  pageSize: 20,
} as const;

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
  /** The client's own: storage refused the file or couldn't be reached. */
  uploadFailed: 'resources.upload_failed',
  /** The client's own: no API in this build. */
  unavailable: 'resources.unavailable',
} as const;

export type NamedRef = { id: string; name: string };

export type ResourcePerson = { id: string; fullName: string; photoUrl: string | null };

export type Resource = {
  id: string;
  title: string;
  description: string;
  fileType: ResourceFileType;
  kind: ResourceKind;
  sizeBytes: number;
  /** Null for a whole category. */
  exam: NamedRef | null;
  /** The category it is for, or its exam's category. */
  category: NamedRef | null;
  isWholeCategory: boolean;
  topic: string | null;
  source: ResourceSource;
  /** The candidate who added it; null for the StudiPod team. */
  uploader: ResourcePerson | null;
  downloadCount: number;
  status: ResourceStatus;
  createdAt: string;
  editedAt: string | null;
  isMine: boolean;
  isReported: boolean;
};

export type ResourcePage = {
  items: Resource[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type ExamOption = NamedRef & {
  categoryId: string | null;
  countryCode: string;
  topics: string[];
};

export type ResourceOptions = {
  exams: ExamOption[];
  categories: NamedRef[];
  myExamIds: string[];
};

export type LibraryQuery = {
  search?: string;
  examId?: string;
  categoryId?: string;
  type?: ResourceKind;
  source?: ResourceSource;
  myExams?: boolean;
  sort?: ResourceSort;
  page?: number;
  pageSize?: number;
};

export type UploadTicket = {
  id: string;
  uploadUrl: string;
  contentType: string;
  fileType: ResourceFileType;
  sizeBytes: number;
  expiresAt: string;
};

export type NewResource = {
  uploadId: string;
  title: string;
  description?: string;
  examId?: string;
  categoryId?: string;
  topic?: string;
};

export type ResourceChange = { title?: string; description?: string };

export type ResourceReport = { reason: ResourceReportReason; details?: string };

export type DownloadLink = {
  url: string;
  fileName: string;
  expiresAt: string;
  downloadCount: number;
};

export type UploadProgress = {
  /** 0 to 1 while the file goes to storage. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

export type ResourcesApi = {
  list: (query: LibraryQuery) => Promise<ResourcePage>;
  options: () => Promise<ResourceOptions>;
  mine: (page?: number) => Promise<ResourcePage>;
  detail: (id: string) => Promise<Resource>;
  startUpload: (file: {
    fileName: string;
    sizeBytes: number;
    contentType?: string;
  }) => Promise<UploadTicket>;
  /** PUTs the file to the ticket's link (no token: the link alone is the permission). */
  putFile: (ticket: UploadTicket, file: Blob, progress?: UploadProgress) => Promise<void>;
  create: (resource: NewResource) => Promise<Resource>;
  update: (id: string, change: ResourceChange) => Promise<Resource>;
  remove: (id: string) => Promise<void>;
  download: (id: string) => Promise<DownloadLink>;
  report: (id: string, report: ResourceReport) => Promise<void>;
};
