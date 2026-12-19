import { describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { FeedApi, UploadOptions } from '@/features/feed/api';

// A video upload with the API: preparing first, then the upload with the prepared file.
const api = { upload: vi.fn() };
const prepareVideo = vi.fn();

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return { ...actual, getFeedApi: () => api as unknown as FeedApi };
});
vi.mock('@/features/feed/lib/video-shrink', () => ({ prepareVideo }));

const { uploadFile } = await import('@/features/feed/components/composer/live-upload');

describe('Uploading a video after preparing it', () => {
  it('reports Preparing, sends the prepared file and says when only the trim was sent', async () => {
    const original = new File([new Uint8Array(10)], 'IMG_0042.MOV', { type: 'video/quicktime' });
    const smaller = new File([new Uint8Array(4)], 'IMG_0042.mp4', { type: 'video/mp4' });
    prepareVideo.mockImplementation(
      (_file: File, options: { onProgress: (fraction: number) => void }) => {
        options.onProgress(0.5);
        return Promise.resolve({ file: smaller, how: 'converted', isTrimmed: true });
      },
    );
    api.upload.mockImplementation((_file: File, _name: string, options: UploadOptions) => {
      options.onProgress?.(1);
      return Promise.resolve({ id: 'upload-7' });
    });
    const phases: string[] = [];
    const result = await uploadFile({
      file: original,
      kind: 'video',
      src: 'blob:x',
      poster: new Blob(['jpeg'], { type: 'image/jpeg' }),
      trim: { start: 2, end: 9 },
      signal: new AbortController().signal,
      onPreparing: (percent) => phases.push(`preparing ${percent}`),
      onProgress: (percent) => phases.push(`uploading ${percent}`),
    });
    expect(result).toEqual({ id: 'upload-7', isTrimmed: true });
    expect(phases).toEqual(['preparing 0', 'preparing 50', 'uploading 99']);
    expect(prepareVideo).toHaveBeenCalledWith(
      original,
      expect.objectContaining({ trim: { start: 2, end: 9 } }),
    );
    expect(api.upload).toHaveBeenCalledWith(smaller, 'IMG_0042.mp4', expect.any(Object));
  });
});
