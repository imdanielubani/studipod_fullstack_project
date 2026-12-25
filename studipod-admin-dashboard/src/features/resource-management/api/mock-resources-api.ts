import { ApiError } from '@/services/http/api-error';

import {
  RESOURCE_ERROR_CODES as CODES,
  RESOURCE_LIMITS,
  type DownloaderPage,
  type ResourceDetail,
  type ResourceFileType,
  type ResourceKind,
  type ResourceListQuery,
  type ResourceOptions,
  type ResourcePage,
  type ResourceReport,
  type ResourcesApi,
} from './contract';

/**
 * An in-memory Resource library for development without the backend (NEXT_PUBLIC_AUTH_MOCK)
 * and for tests. Behaves like the API: same filters, counts, errors and audit-free changes.
 */

const OPTIONS: ResourceOptions = {
  exams: [
    {
      id: 'gb-plab-1',
      name: 'PLAB 1',
      categoryId: 'health',
      countryCode: 'GB',
      topics: ['Cardiology', 'Respiratory'],
    },
    { id: 'us-nclex-rn', name: 'NCLEX-RN', categoryId: 'health', countryCode: 'US', topics: [] },
    { id: 'gb-sqe1', name: 'SQE1', categoryId: 'law', countryCode: 'GB', topics: ['Contract law'] },
  ],
  categories: [
    { id: 'health', name: 'Health' },
    { id: 'law', name: 'Law' },
  ],
};

const KIND_OF: Record<ResourceFileType, ResourceKind> = {
  pdf: 'pdf',
  doc: 'word',
  docx: 'word',
  ppt: 'powerpoint',
  pptx: 'powerpoint',
};

const CONTENT_TYPES: Record<ResourceFileType, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

type Downloader = DownloaderPage['items'][number];
type Stored = { detail: ResourceDetail; downloaders: Downloader[] };

const AMARA = { id: 'usr_amara', fullName: 'Amara Nwosu', photoUrl: null };
const TUNDE = { id: 'usr_tunde', fullName: 'Tunde Bello', photoUrl: null };

function resource(
  id: string,
  title: string,
  fileType: ResourceFileType,
  scope: { examId?: string; categoryId?: string },
  extra: Partial<ResourceDetail> = {},
): ResourceDetail {
  const exam = OPTIONS.exams.find((item) => item.id === scope.examId) ?? null;
  const categoryId = scope.categoryId ?? exam?.categoryId ?? null;
  const category = OPTIONS.categories.find((item) => item.id === categoryId) ?? null;
  return {
    id,
    title,
    description: `${title}, written for revision.`,
    fileType,
    kind: KIND_OF[fileType],
    sizeBytes: 482_113,
    exam: exam ? { id: exam.id, name: exam.name } : null,
    category,
    isWholeCategory: !exam,
    topic: null,
    source: 'studipod',
    uploader: null,
    downloadCount: 0,
    status: 'live',
    createdAt: '2026-12-20T09:00:00.000Z',
    editedAt: null,
    uniqueDownloaders: 0,
    openReports: 0,
    file: { originalFileName: `${id}.${fileType}`, contentType: CONTENT_TYPES[fileType] },
    uploaderCard: null,
    addedBy: null,
    removal: null,
    reports: [],
    ...extra,
  };
}

function seed(): Stored[] {
  const report: ResourceReport = {
    id: 'rep_1',
    reason: 'spam',
    details: 'It is an advert for a paid course.',
    status: 'open',
    reporter: TUNDE,
    createdAt: '2026-12-23T10:00:00.000Z',
    resolvedAt: null,
    resolutionNote: null,
    resolvedBy: null,
  };
  return [
    {
      detail: resource(
        'res_plab',
        'PLAB 1 High Yield Revision Checklist',
        'pdf',
        { examId: 'gb-plab-1' },
        {
          downloadCount: 3,
          uniqueDownloaders: 2,
          createdAt: '2026-12-21T09:00:00.000Z',
        },
      ),
      downloaders: [
        {
          user: AMARA,
          downloads: 1,
          firstDownloadedAt: '2026-12-22T09:00:00.000Z',
          lastDownloadedAt: '2026-12-22T09:00:00.000Z',
        },
        {
          user: TUNDE,
          downloads: 2,
          firstDownloadedAt: '2026-12-21T12:00:00.000Z',
          lastDownloadedAt: '2026-12-21T15:00:00.000Z',
        },
      ],
    },
    {
      detail: resource(
        'res_sepsis',
        'Sepsis First Hour Notes',
        'docx',
        { examId: 'gb-plab-1' },
        {
          source: 'community',
          uploader: AMARA,
          uploaderCard: {
            ...AMARA,
            email: 'amara.nwosu@example.com',
            status: 'active',
            resourceCount: 1,
          },
          openReports: 1,
          reports: [report],
          createdAt: '2026-12-22T09:00:00.000Z',
        },
      ),
      downloaders: [],
    },
    {
      detail: resource(
        'res_contract',
        'SQE1 Contract Law Essentials',
        'pptx',
        { categoryId: 'law' },
        {
          createdAt: '2026-12-19T09:00:00.000Z',
        },
      ),
      downloaders: [],
    },
  ];
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const notFound = () =>
  new ApiError({ status: 404, code: CODES.notFound, message: 'This resource isn’t available.' });

function matches(item: ResourceDetail, query: ResourceListQuery): boolean {
  const search = query.search.trim().toLowerCase();
  const uploader = query.uploader.trim().toLowerCase();
  if (search && !`${item.title} ${item.description}`.toLowerCase().includes(search)) return false;
  if (uploader && !(item.uploader?.fullName.toLowerCase().includes(uploader) ?? false))
    return false;
  if (
    query.examId &&
    item.exam?.id !== query.examId &&
    !(
      item.isWholeCategory &&
      item.category?.id === OPTIONS.exams.find((e) => e.id === query.examId)?.categoryId
    )
  )
    return false;
  if (query.categoryId && item.category?.id !== query.categoryId) return false;
  if (query.type && item.kind !== query.type) return false;
  if (query.source === 'admin' && item.uploader) return false;
  if (query.source === 'user' && !item.uploader) return false;
  return true;
}

const inTab = (item: ResourceDetail, tab: ResourceListQuery['status']) =>
  tab === 'all' || (tab === 'reported' ? item.openReports > 0 : item.status === tab);

export function createMockResourcesApi({
  latencyMs = 250,
}: { latencyMs?: number } = {}): ResourcesApi {
  const store = seed();
  let nextId = 1;
  const uploads = new Map<
    string,
    { fileName: string; fileType: ResourceFileType; sizeBytes: number }
  >();
  const wait = () => delay(latencyMs);
  const find = (id: string) => {
    const stored = store.find((item) => item.detail.id === id);
    if (!stored) throw notFound();
    return stored;
  };
  const update = (id: string, change: (detail: ResourceDetail) => ResourceDetail) => {
    const stored = find(id);
    stored.detail = change(stored.detail);
    return stored.detail;
  };

  return {
    async getSummary() {
      await wait();
      return { openReports: store.reduce((sum, item) => sum + item.detail.openReports, 0) };
    },
    async getOptions() {
      await wait();
      return OPTIONS;
    },
    async listResources(query) {
      await wait();
      const filtered = store.map((item) => item.detail).filter((item) => matches(item, query));
      const rows = filtered
        .filter((item) => inTab(item, query.status))
        .sort((a, b) =>
          query.sort === 'downloads'
            ? b.downloadCount - a.downloadCount || b.createdAt.localeCompare(a.createdAt)
            : b.createdAt.localeCompare(a.createdAt),
        );
      const pageSize = RESOURCE_LIMITS.pageSize;
      const page: ResourcePage = {
        items: rows.slice((query.page - 1) * pageSize, query.page * pageSize),
        page: query.page,
        pageSize,
        total: rows.length,
        totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
        counts: {
          all: filtered.length,
          live: filtered.filter((item) => item.status === 'live').length,
          removed: filtered.filter((item) => item.status === 'removed').length,
          reported: filtered.filter((item) => item.openReports > 0).length,
        },
      };
      return page;
    },
    async getResource(id) {
      await wait();
      return find(id).detail;
    },
    async listDownloaders(id, page) {
      await wait();
      const stored = find(id);
      const pageSize = RESOURCE_LIMITS.pageSize;
      return {
        items: stored.downloaders.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: stored.downloaders.length,
        totalPages: Math.max(1, Math.ceil(stored.downloaders.length / pageSize)),
        totalDownloads: stored.detail.downloadCount,
      };
    },
    async startUpload(file) {
      await wait();
      const fileType = /\.([a-z]+)$/i.exec(file.fileName)?.[1]?.toLowerCase() as ResourceFileType;
      if (!(fileType in KIND_OF)) {
        throw new ApiError({
          status: 415,
          code: CODES.fileUnsupported,
          message: 'Choose a PDF, Word or PowerPoint file.',
        });
      }
      if (file.sizeBytes > RESOURCE_LIMITS.maxBytes) {
        throw new ApiError({
          status: 413,
          code: CODES.fileTooLarge,
          message: 'That file is too large.',
        });
      }
      const id = `upl_${nextId++}`;
      uploads.set(id, { fileName: file.fileName, fileType, sizeBytes: file.sizeBytes });
      return {
        id,
        uploadUrl: `https://upload.example.com/${id}`,
        contentType: CONTENT_TYPES[fileType],
        fileType,
        sizeBytes: file.sizeBytes,
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      };
    },
    async sendFile(_ticket, _file, onProgress) {
      onProgress(0.5);
      await wait();
      onProgress(1);
    },
    async createResource(input) {
      await wait();
      const upload = uploads.get(input.uploadId);
      if (!upload) {
        throw new ApiError({
          status: 404,
          code: CODES.uploadNotFound,
          message: 'We couldn’t find that upload.',
        });
      }
      uploads.delete(input.uploadId);
      const detail = resource(`res_new_${nextId++}`, input.title, upload.fileType, input, {
        description: input.description ?? '',
        topic: input.topic ?? null,
        sizeBytes: upload.sizeBytes,
        createdAt: new Date().toISOString(),
        addedBy: { id: 'adm_1', fullName: 'Daniel Ubani' },
        file: { originalFileName: upload.fileName, contentType: CONTENT_TYPES[upload.fileType] },
      });
      store.push({ detail, downloaders: [] });
      return detail;
    },
    async updateResource(id, edit) {
      await wait();
      return update(id, (detail) => ({ ...detail, ...edit, editedAt: new Date().toISOString() }));
    },
    async removeResource(id, reason) {
      await wait();
      if (find(id).detail.status === 'removed') {
        throw new ApiError({
          status: 409,
          code: CODES.invalidState,
          message: 'This resource is already removed.',
        });
      }
      return update(id, (detail) => ({
        ...detail,
        status: 'removed',
        removal: {
          removedAt: new Date().toISOString(),
          reason,
          removedBy: { id: 'adm_1', fullName: 'Daniel Ubani' },
        },
      }));
    },
    async restoreResource(id) {
      await wait();
      if (find(id).detail.status === 'live') {
        throw new ApiError({
          status: 409,
          code: CODES.invalidState,
          message: 'This resource is live already.',
        });
      }
      return update(id, (detail) => ({ ...detail, status: 'live', removal: null }));
    },
    async downloadLink(id) {
      await wait();
      const { detail } = find(id);
      return {
        url: `https://files.example.com/${detail.id}.${detail.fileType}?download=1`,
        fileName: `${detail.title}.${detail.fileType}`,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        downloadCount: detail.downloadCount,
      };
    },
    async resolveReport(id, reportId, note) {
      await wait();
      const report = find(id).detail.reports.find((item) => item.id === reportId);
      if (!report) throw notFound();
      if (report.status === 'resolved') {
        throw new ApiError({
          status: 409,
          code: CODES.alreadyResolved,
          message: 'This report was already resolved.',
        });
      }
      return update(id, (detail) => {
        const reports = detail.reports.map((item) =>
          item.id === reportId
            ? {
                ...item,
                status: 'resolved' as const,
                resolutionNote: note,
                resolvedAt: new Date().toISOString(),
                resolvedBy: { id: 'adm_1', fullName: 'Daniel Ubani' },
              }
            : item,
        );
        return {
          ...detail,
          reports,
          openReports: reports.filter((item) => item.status === 'open').length,
        };
      });
    },
  };
}
