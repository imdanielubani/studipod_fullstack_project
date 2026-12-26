import { ApiError } from '@/lib/api/api-error';

import {
  RESOURCE_ERROR_CODES,
  RESOURCE_RULES,
  type ExamOption,
  type NamedRef,
  type Resource,
  type ResourceFileType,
  type ResourceKind,
  type ResourcePage,
  type ResourcesApi,
  type UploadTicket,
} from '@/features/resources/api/contract';

/**
 * The Resource library without an API (development and tests): a few StudiPod team and
 * community resources in memory, filtered, paged, downloaded and reported like the real one.
 * Uploads "reach storage" at once; downloads point at a local placeholder link.
 */

export const MOCK_ME_ID = 'me';
export const MOCK_CATEGORIES: NamedRef[] = [
  { id: 'health', name: 'Health' },
  { id: 'law', name: 'Law' },
];
export const MOCK_EXAMS: ExamOption[] = [
  {
    id: 'gb-plab-1',
    name: 'PLAB 1',
    categoryId: 'health',
    countryCode: 'GB',
    topics: ['Cardiology', 'Respiratory'],
  },
  { id: 'gb-final-frca', name: 'Final FRCA', categoryId: 'health', countryCode: 'GB', topics: [] },
  { id: 'gb-sqe1', name: 'SQE1', categoryId: 'law', countryCode: 'GB', topics: ['Contract law'] },
];
export const MOCK_MY_EXAM_IDS = ['gb-plab-1'];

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

const examRef = (id: string): NamedRef | null => {
  const exam = MOCK_EXAMS.find((item) => item.id === id);
  return exam ? { id: exam.id, name: exam.name } : null;
};
const categoryRef = (id: string | null): NamedRef | null =>
  MOCK_CATEGORIES.find((item) => item.id === id) ?? null;

type Seed = Pick<Resource, 'id' | 'title' | 'description' | 'fileType' | 'sizeBytes'> & {
  examId?: string;
  categoryId?: string;
  uploader?: Resource['uploader'];
  downloadCount?: number;
  daysAgo: number;
};

function build(seed: Seed, now: number): Resource {
  const exam = seed.examId ? examRef(seed.examId) : null;
  const examCategory = seed.examId
    ? (MOCK_EXAMS.find((item) => item.id === seed.examId)?.categoryId ?? null)
    : null;
  return {
    id: seed.id,
    title: seed.title,
    description: seed.description,
    fileType: seed.fileType,
    kind: KIND_OF[seed.fileType],
    sizeBytes: seed.sizeBytes,
    exam,
    category: categoryRef(seed.categoryId ?? examCategory),
    isWholeCategory: !seed.examId,
    topic: null,
    source: seed.uploader ? 'community' : 'studipod',
    uploader: seed.uploader ?? null,
    downloadCount: seed.downloadCount ?? 0,
    status: 'live',
    createdAt: new Date(now - seed.daysAgo * 86_400_000).toISOString(),
    editedAt: null,
    isMine: seed.uploader?.id === MOCK_ME_ID,
    isReported: false,
  };
}

const SEEDS: Seed[] = [
  {
    id: 'r-plab-checklist',
    title: 'PLAB 1 High Yield Revision Checklist',
    description: 'A topic by topic checklist for the last four weeks before PLAB 1.',
    fileType: 'pdf',
    sizeBytes: 48_213,
    examId: 'gb-plab-1',
    downloadCount: 42,
    daysAgo: 3,
  },
  {
    id: 'r-study-planner',
    title: 'Twelve Week Study Planning Toolkit',
    description: 'Weekly plans, mock exam timing and a revision tracker for any health exam.',
    fileType: 'pptx',
    sizeBytes: 182_004,
    categoryId: 'health',
    downloadCount: 18,
    daysAgo: 5,
  },
  {
    id: 'r-sqe-contract',
    title: 'SQE1 Contract Law Essentials',
    description: 'Formation, terms, misrepresentation and remedies with practice questions.',
    fileType: 'pdf',
    sizeBytes: 51_870,
    examId: 'gb-sqe1',
    downloadCount: 9,
    daysAgo: 8,
  },
  {
    id: 'r-cardio-notes',
    title: 'Cardiology Flash Notes',
    description: 'My own notes on murmurs and heart failure.',
    fileType: 'docx',
    sizeBytes: 23_400,
    examId: 'gb-plab-1',
    uploader: { id: 'u-amara', fullName: 'Amara Nwosu', photoUrl: null },
    downloadCount: 4,
    daysAgo: 1,
  },
  {
    id: 'r-my-ecg',
    title: 'ECG Patterns I Keep Forgetting',
    description: 'A short list of the patterns I revise every week.',
    fileType: 'pdf',
    sizeBytes: 15_030,
    examId: 'gb-plab-1',
    uploader: { id: MOCK_ME_ID, fullName: 'Daniel Ubani', photoUrl: null },
    downloadCount: 2,
    daysAgo: 2,
  },
];

type State = { resources: Resource[]; uploads: Map<string, UploadTicket>; counter: number };
let state: State = fresh();

function fresh(): State {
  const now = Date.now();
  return { resources: SEEDS.map((seed) => build(seed, now)), uploads: new Map(), counter: 0 };
}

export function resetMockResourcesState(): void {
  state = fresh();
}

export function mockResourcesState(): State {
  return state;
}

const notFound = () =>
  new ApiError({ status: 404, code: RESOURCE_ERROR_CODES.notFound, message: 'Not found.' });

function page(
  items: Resource[],
  pageNumber = 1,
  pageSize: number = RESOURCE_RULES.pageSize,
): ResourcePage {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  return {
    items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
    page: pageNumber,
    pageSize,
    total: items.length,
    totalPages,
  };
}

const examCategory = (examId: string) => MOCK_EXAMS.find((exam) => exam.id === examId)?.categoryId;

function forExams(resource: Resource, examIds: readonly string[]): boolean {
  if (resource.exam) return examIds.includes(resource.exam.id);
  return examIds.some((id) => examCategory(id) === resource.category?.id);
}

export function createMockResourcesApi({
  latencyMs = 0,
}: { latencyMs?: number } = {}): ResourcesApi {
  const wait = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      const run = () => {
        try {
          resolve(value());
        } catch (error: unknown) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      };
      if (latencyMs > 0) setTimeout(run, latencyMs);
      else queueMicrotask(run);
    });
  const find = (id: string) => {
    const found = state.resources.find((item) => item.id === id);
    if (!found || (found.status === 'removed' && !found.isMine)) throw notFound();
    return found;
  };
  const replace = (next: Resource) => {
    state.resources = state.resources.map((item) => (item.id === next.id ? next : item));
    return next;
  };

  return {
    list: (query) =>
      wait(() => {
        const search = query.search?.trim().toLowerCase();
        const items = state.resources
          .filter((item) => item.status === 'live')
          .filter(
            (item) =>
              !search ||
              item.title.toLowerCase().includes(search) ||
              item.description.toLowerCase().includes(search),
          )
          .filter((item) => !query.examId || forExams(item, [query.examId]))
          .filter((item) => !query.categoryId || item.category?.id === query.categoryId)
          .filter((item) => !query.type || item.kind === query.type)
          .filter((item) => !query.source || item.source === query.source)
          .filter((item) => !query.myExams || forExams(item, MOCK_MY_EXAM_IDS))
          .sort((a, b) =>
            query.sort === 'downloads' && a.downloadCount !== b.downloadCount
              ? b.downloadCount - a.downloadCount
              : b.createdAt.localeCompare(a.createdAt),
          );
        return page(items, query.page, query.pageSize);
      }),
    options: () =>
      wait(() => ({
        exams: MOCK_EXAMS,
        categories: MOCK_CATEGORIES,
        myExamIds: [...MOCK_MY_EXAM_IDS],
      })),
    mine: (pageNumber) =>
      wait(() =>
        page(
          state.resources
            .filter((item) => item.isMine)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
          pageNumber,
        ),
      ),
    detail: (id) => wait(() => find(id)),
    startUpload: (file) =>
      wait(() => {
        const fileType = file.fileName.split('.').pop()?.toLowerCase() as ResourceFileType;
        if (!(fileType in CONTENT_TYPES)) {
          throw new ApiError({
            status: 415,
            code: RESOURCE_ERROR_CODES.fileUnsupported,
            message: 'Unsupported file.',
          });
        }
        state.counter += 1;
        const ticket: UploadTicket = {
          id: `upload-${state.counter}`,
          uploadUrl: `https://upload.example.invalid/${state.counter}`,
          contentType: CONTENT_TYPES[fileType],
          fileType,
          sizeBytes: file.sizeBytes,
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        };
        state.uploads.set(ticket.id, ticket);
        return ticket;
      }),
    putFile: (_ticket, _file, progress) =>
      wait(() => {
        progress?.onProgress?.(0.5);
        progress?.onProgress?.(1);
      }),
    create: (input) =>
      wait(() => {
        const ticket = state.uploads.get(input.uploadId);
        if (!ticket) {
          throw new ApiError({
            status: 404,
            code: RESOURCE_ERROR_CODES.uploadNotFound,
            message: 'Upload not found.',
          });
        }
        state.uploads.delete(input.uploadId);
        const created: Resource = {
          ...build(
            {
              id: `r-new-${state.counter}`,
              title: input.title.trim(),
              description: input.description?.trim() ?? '',
              fileType: ticket.fileType,
              sizeBytes: ticket.sizeBytes,
              ...(input.examId ? { examId: input.examId } : { categoryId: input.categoryId }),
              uploader: { id: MOCK_ME_ID, fullName: 'Daniel Ubani', photoUrl: null },
              daysAgo: 0,
            },
            Date.now(),
          ),
          topic: input.topic ?? null,
        };
        state.resources = [created, ...state.resources];
        return created;
      }),
    update: (id, change) =>
      wait(() => {
        const found = find(id);
        if (!found.isMine) {
          throw new ApiError({ status: 403, code: RESOURCE_ERROR_CODES.notOwner, message: 'No.' });
        }
        return replace({
          ...found,
          ...(change.title === undefined ? {} : { title: change.title.trim() }),
          ...(change.description === undefined ? {} : { description: change.description.trim() }),
          editedAt: new Date().toISOString(),
        });
      }),
    remove: (id) =>
      wait(() => {
        find(id);
        state.resources = state.resources.filter((item) => item.id !== id);
      }),
    download: (id) =>
      wait(() => {
        const found = find(id);
        const next = replace({ ...found, downloadCount: found.downloadCount + 1 });
        return {
          url: `https://files.example.invalid/${encodeURIComponent(id)}?download=1`,
          fileName: `${found.title}.${found.fileType}`,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
          downloadCount: next.downloadCount,
        };
      }),
    report: (id) =>
      wait(() => {
        const found = find(id);
        if (found.isReported) {
          throw new ApiError({
            status: 409,
            code: RESOURCE_ERROR_CODES.alreadyReported,
            message: 'Already reported.',
          });
        }
        replace({ ...found, isReported: true });
      }),
  };
}
