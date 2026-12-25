import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  librarySearch,
  putToStorage,
  resourcePageSchema,
  resourceSchema,
} from '@/features/resources/api/http-resources-api';
import {
  checkFile,
  fieldsOf,
  fileTypeOf,
  formatSize,
  resourceProblemOf,
  titleFromFileName,
} from '@/features/resources/lib/resource-files';
import { ApiError } from '@/lib/api/api-error';

const RESOURCE = {
  id: '0192f0c4-0000-7000-8000-0000000000a1',
  title: 'PLAB 1 High Yield Revision Checklist',
  description: 'A checklist.',
  fileType: 'pdf',
  kind: 'pdf',
  sizeBytes: 48213,
  exam: { id: 'gb-plab-1', name: 'PLAB 1' },
  category: { id: 'health', name: 'Health' },
  isWholeCategory: false,
  topic: null,
  source: 'studipod',
  uploader: null,
  downloadCount: 3,
  status: 'live',
  createdAt: '2026-12-20T10:00:00.000Z',
  editedAt: null,
  isMine: false,
  isReported: false,
};

describe('library address', () => {
  it('sends only what differs from the defaults', () => {
    expect(librarySearch({})).toBe('');
    expect(librarySearch({ sort: 'newest', page: 1, search: '  ' })).toBe('');
    expect(
      librarySearch({
        search: ' ecg ',
        examId: 'gb-plab-1',
        type: 'powerpoint',
        source: 'community',
        myExams: true,
        sort: 'downloads',
        page: 2,
      }),
    ).toBe(
      '?search=ecg&examId=gb-plab-1&type=powerpoint&source=community&myExams=true&sort=downloads&page=2',
    );
  });
});

describe('resource schemas', () => {
  it('reads a resource and a page of them, with the StudiPod team as a null uploader', () => {
    expect(resourceSchema.parse(RESOURCE).uploader).toBeNull();
    const page = resourcePageSchema.parse({
      items: [RESOURCE],
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });
    expect(page.items).toHaveLength(1);
  });

  it('rejects a file type the library does not take', () => {
    expect(resourceSchema.safeParse({ ...RESOURCE, fileType: 'exe' }).success).toBe(false);
  });
});

describe('file checks', () => {
  it('takes PDF, Word and PowerPoint files up to 50 MB', () => {
    expect(fileTypeOf('Notes.PDF')).toBe('pdf');
    expect(fileTypeOf('slides.pptx')).toBe('pptx');
    expect(fileTypeOf('setup.exe')).toBeNull();
    expect(checkFile({ name: 'a.docx', size: 1000 })).toBeNull();
    expect(checkFile({ name: 'a.exe', size: 1000 })).toBe('type');
    expect(checkFile({ name: 'a.pdf', size: 0 })).toBe('empty');
    expect(checkFile({ name: 'a.pdf', size: 50 * 1024 * 1024 + 1 })).toBe('size');
  });

  it('formats sizes and suggests a title from the file name', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(48_213)).toBe('47 KB');
    expect(formatSize(1_258_291)).toBe('1.2 MB');
    expect(titleFromFileName('sepsis_notes-final.pdf')).toBe('sepsis notes final');
  });

  it('maps error codes and validation fields', () => {
    expect(
      resourceProblemOf(
        new ApiError({ status: 413, code: 'resources.file_too_large', message: '' }),
      ),
    ).toBe('fileTooLarge');
    expect(resourceProblemOf(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: '' }))).toBe(
      'offline',
    );
    expect(resourceProblemOf(new Error('x'))).toBe('other');
    const invalid = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: '',
      fieldErrors: [
        { field: 'title', issue: 'too short' },
        { field: 'categoryId', issue: 'one of' },
        { field: 'unknown', issue: 'x' },
      ],
    });
    expect(fieldsOf(invalid)).toEqual(['title', 'scope']);
  });
});

class FakeXhr {
  static last: FakeXhr | null = null;
  method = '';
  url = '';
  headers: Record<string, string> = {};
  withCredentials = true;
  timeout = 0;
  status = 0;
  body: unknown = null;
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
  abort() {
    this.onabort?.();
  }
}

describe('upload to storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  const ticket = {
    id: 'u1',
    uploadUrl: 'https://storage.example.com/put?sig=1',
    contentType: 'application/pdf',
    fileType: 'pdf' as const,
    sizeBytes: 4,
    expiresAt: '2026-12-25T12:00:00.000Z',
  };

  it('puts the file with the exact content type, no credentials, and reports progress', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const onProgress = vi.fn();
    const file = new Blob(['%PDF']);
    const done = putToStorage(ticket, file, { onProgress });
    const xhr = FakeXhr.last!;
    expect(xhr.method).toBe('PUT');
    expect(xhr.url).toBe(ticket.uploadUrl);
    expect(xhr.headers).toEqual({ 'Content-Type': 'application/pdf' });
    expect(xhr.withCredentials).toBe(false);
    expect(xhr.body).toBe(file);
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 } as ProgressEvent);
    xhr.status = 200;
    xhr.onload?.();
    await done;
    expect(onProgress.mock.calls.map(([value]) => value)).toEqual([0.25, 1]);
  });

  it('fails with upload_failed when storage refuses, and with AbortError when cancelled', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const refused = putToStorage(ticket, new Blob(['x']));
    FakeXhr.last!.status = 403;
    FakeXhr.last!.onload?.();
    await expect(refused).rejects.toMatchObject({ code: 'resources.upload_failed', status: 403 });

    const controller = new AbortController();
    const cancelled = putToStorage(ticket, new Blob(['x']), { signal: controller.signal });
    controller.abort();
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
  });
});
