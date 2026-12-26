import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ApiUpload, UploadOptions } from '@/features/feed/api';
import {
  DIRECT_PUT_FAILED,
  canGoDirect,
  putToStorage,
  shouldSendThroughServer,
  uploadVideoDirect,
  type DirectTicket,
  type DirectUploadSteps,
} from '@/features/feed/api/direct-upload';
import { DEFAULT_CROP, type DraftMedia } from '@/features/feed/components/composer/composer-model';
import { MediaTile } from '@/features/feed/components/composer/media-tiles';
import { ReelDetailsStep } from '@/features/feed/components/composer/reel-details-step';
import { EMPTY_REEL_DRAFT } from '@/features/feed/components/composer/reel-draft';
import { postDraftReducer, EMPTY_POST_DRAFT } from '@/features/feed/components/composer/post-draft';
import { fitInside, outputTypeFor } from '@/features/feed/lib/photo-shrink-core';
import {
  PHOTO_MAX_SIDE,
  POSTER_MAX_SIDE,
  SMALL_PHOTO_BYTES,
  shrinkImage,
  shrinkPhoto,
  shrinkPoster,
} from '@/features/feed/lib/photo-shrink';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

const MB = 1024 * 1024;
const big = (type: string, bytes = 4 * MB, name = 'IMG_2041.jpeg') =>
  new File([new Uint8Array(bytes)], name, { type, lastModified: 1_700_000_000_000 });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Photos made smaller before upload', () => {
  it('fits inside the longest side and never makes a photo larger', () => {
    expect(fitInside(4032, 3024, 2160)).toEqual({ width: 2160, height: 1620 });
    expect(fitInside(3024, 4032, 2160)).toEqual({ width: 1620, height: 2160 });
    expect(fitInside(1200, 800, 2160)).toEqual({ width: 1200, height: 800 });
    expect(fitInside(9000, 2, 2160)).toEqual({ width: 2160, height: 1 });
  });

  it('keeps JPEG and WebP, turns PNG into WebP and leaves other types alone', () => {
    expect(outputTypeFor('image/jpeg')).toBe('image/jpeg');
    expect(outputTypeFor('image/webp')).toBe('image/webp');
    expect(outputTypeFor('image/png')).toBe('image/webp');
    expect(outputTypeFor('image/gif')).toBeNull();
    expect(outputTypeFor('video/mp4')).toBeNull();
  });

  it('sends the smaller copy at the server size and quality, with a matching name', async () => {
    const encode = vi.fn(() =>
      Promise.resolve(new Blob([new Uint8Array(300_000)], { type: 'image/jpeg' })),
    );
    const photo = big('image/jpeg');
    const sent = await shrinkPhoto(photo, { encode });
    expect(encode).toHaveBeenCalledWith(photo, {
      maxSide: PHOTO_MAX_SIDE,
      type: 'image/jpeg',
      quality: 0.85,
    });
    expect(sent).not.toBe(photo);
    expect(sent).toMatchObject({ name: 'IMG_2041.jpg', type: 'image/jpeg', size: 300_000 });
    expect(sent.lastModified).toBe(photo.lastModified);

    const png = await shrinkPhoto(big('image/png', 4 * MB, 'notes.png'), {
      encode: () => Promise.resolve(new Blob(['w'], { type: 'image/webp' })),
    });
    expect(png).toMatchObject({ name: 'notes.webp', type: 'image/webp' });
  });

  it('keeps the original when it is small, unreadable or not made smaller', async () => {
    const encode = vi.fn(() => Promise.resolve(new Blob(['x'], { type: 'image/jpeg' })));
    const small = big('image/jpeg', SMALL_PHOTO_BYTES);
    expect(await shrinkPhoto(small, { encode })).toBe(small);
    expect(encode).not.toHaveBeenCalled();

    const gif = big('image/gif');
    expect(await shrinkPhoto(gif, { encode })).toBe(gif);

    const photo = big('image/jpeg');
    expect(await shrinkPhoto(photo, { encode: () => Promise.resolve(null) })).toBe(photo);
    expect(await shrinkPhoto(photo, { encode: () => Promise.reject(new Error('decode')) })).toBe(
      photo,
    );
    const larger = new Blob([new Uint8Array(5 * MB)], { type: 'image/jpeg' });
    expect(await shrinkPhoto(photo, { encode: () => Promise.resolve(larger) })).toBe(photo);
  });

  it('keeps the original where the browser cannot draw it', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    const photo = big('image/jpeg');
    expect(await shrinkImage(photo)).toBe(photo);
  });

  it('fits cover stills inside what the server keeps for them', async () => {
    const encode = vi.fn((_source: Blob, _request: { maxSide: number }) =>
      Promise.resolve(new Blob(['x'], { type: 'image/jpeg' })),
    );
    await shrinkPoster(new Blob([new Uint8Array(900_000)], { type: 'image/jpeg' }), { encode });
    expect(encode.mock.calls[0]?.[1]).toMatchObject({ maxSide: POSTER_MAX_SIDE });
  });
});

const UPLOAD: ApiUpload = {
  id: 'upload-1',
  kind: 'video',
  url: null,
  posterUrl: null,
  width: null,
  height: null,
  durationSeconds: 42,
  sizeBytes: 3,
};
const TICKET: DirectTicket = {
  id: 'direct-1',
  uploadUrl: 'https://storage.test/feed/u/clip.mp4?X-Amz-Signature=abc',
  contentType: 'video/mp4',
  expiresAt: '2026-12-18T10:15:00.000Z',
};
const video = () => new File(['mp4'], 'clip.mp4', { type: 'video/mp4' });

function steps(overrides: Partial<DirectUploadSteps> = {}) {
  return {
    start: vi.fn(() => Promise.resolve(TICKET)),
    put: vi.fn((_ticket: DirectTicket, _file: Blob, options: UploadOptions) => {
      options.onProgress?.(0.5);
      options.onProgress?.(1);
      return Promise.resolve();
    }),
    complete: vi.fn(() => Promise.resolve(UPLOAD)),
    throughServer: vi.fn(() => Promise.resolve({ ...UPLOAD, id: 'server-1' })),
    ...overrides,
  };
}

const apiError = (status: number, code: string) => new ApiError({ status, code, message: code });

describe('Videos straight to storage', () => {
  it('goes direct only for MP4 and MOV files', () => {
    expect(canGoDirect(video())).toBe(true);
    expect(canGoDirect(new File(['m'], 'clip.mov', { type: 'video/quicktime' }))).toBe(true);
    expect(canGoDirect(new File([''], 'empty.mp4', { type: 'video/mp4' }))).toBe(false);
    expect(canGoDirect(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }))).toBe(false);
    expect(canGoDirect(new File(['x'], 'clip', { type: '' }))).toBe(false);
  });

  it('declares the file, sends it with progress, then says Finishing while it is checked', async () => {
    const events: string[] = [];
    const flow = steps();
    const poster = new Blob(['jpg'], { type: 'image/jpeg' });
    const upload = await uploadVideoDirect(
      video(),
      'clip.mp4',
      {
        poster,
        onProgress: (fraction) => events.push(`progress ${fraction}`),
        onSent: () => events.push('sent'),
      },
      flow,
    );
    expect(upload.id).toBe('upload-1');
    expect(flow.start).toHaveBeenCalledWith(
      { contentType: 'video/mp4', sizeBytes: 3, fileName: 'clip.mp4' },
      undefined,
    );
    expect(flow.complete).toHaveBeenCalledWith('direct-1', poster, undefined);
    expect(events).toEqual(['progress 0.5', 'progress 1', 'sent']);
    expect(flow.throughServer).not.toHaveBeenCalled();
  });

  it('goes through the API when storage refuses the PUT (CORS not set up yet), starting the bar again', async () => {
    const progress: number[] = [];
    const flow = steps({
      put: vi.fn(() => Promise.reject(apiError(0, DIRECT_PUT_FAILED))),
    });
    const upload = await uploadVideoDirect(
      video(),
      'clip.mp4',
      { onProgress: (f) => progress.push(f) },
      flow,
    );
    expect(upload.id).toBe('server-1');
    expect(progress).toEqual([0]);
    expect(flow.complete).not.toHaveBeenCalled();
  });

  it('goes through the API when the link can’t be had or checking fails on the server', async () => {
    for (const error of [
      apiError(0, 'NETWORK_ERROR'),
      apiError(404, 'NOT_FOUND'),
      apiError(429, 'feed.too_many_uploads'),
      apiError(503, 'feed.files_unavailable'),
    ]) {
      const flow = steps({ start: vi.fn(() => Promise.reject(error)) });
      expect((await uploadVideoDirect(video(), 'clip.mp4', {}, flow)).id).toBe('server-1');
    }
    const missing = steps({
      complete: vi.fn(() => Promise.reject(apiError(400, 'feed.upload_not_found'))),
    });
    expect((await uploadVideoDirect(video(), 'clip.mp4', {}, missing)).id).toBe('server-1');
    const broken = steps({ put: vi.fn(() => Promise.reject(new TypeError('Failed'))) });
    expect((await uploadVideoDirect(video(), 'clip.mp4', {}, broken)).id).toBe('server-1');
  });

  it('shows the API’s answer about the video itself instead of sending it again', async () => {
    for (const error of [
      apiError(413, 'feed.file_too_large'),
      apiError(415, 'feed.file_unsupported'),
      apiError(400, 'feed.video_too_long'),
      apiError(403, 'feed.posting_paused'),
    ]) {
      const flow = steps({ complete: vi.fn(() => Promise.reject(error)) });
      await expect(uploadVideoDirect(video(), 'clip.mp4', {}, flow)).rejects.toBe(error);
      expect(flow.throughServer).not.toHaveBeenCalled();
    }
    const tooBig = apiError(413, 'feed.file_too_large');
    const flow = steps({ start: vi.fn(() => Promise.reject(tooBig)) });
    await expect(uploadVideoDirect(video(), 'clip.mp4', {}, flow)).rejects.toBe(tooBig);
  });

  it('stops without a second try when cancelled', async () => {
    const abort = new DOMException('cancelled', 'AbortError');
    const flow = steps({ put: vi.fn(() => Promise.reject(abort)) });
    await expect(uploadVideoDirect(video(), 'clip.mp4', {}, flow)).rejects.toBe(abort);
    expect(flow.throughServer).not.toHaveBeenCalled();
    expect(shouldSendThroughServer(abort)).toBe(false);
    expect(shouldSendThroughServer(new Error('x'))).toBe(false);
  });
});

/** A stand-in XMLHttpRequest that records what was sent and answers `status`. */
function fakeXhr(status: number, failWith?: 'error') {
  const sent: {
    method?: string;
    url?: string;
    headers: Record<string, string>;
    body?: unknown;
    withCredentials?: boolean;
  } = {
    headers: {},
  };
  class FakeRequest {
    status = 0;
    timeout = 0;
    withCredentials = true;
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ontimeout: (() => void) | null = null;
    onabort: (() => void) | null = null;
    open(method: string, url: string) {
      sent.method = method;
      sent.url = url;
    }
    setRequestHeader(name: string, value: string) {
      sent.headers[name] = value;
    }
    abort() {
      this.onabort?.();
    }
    send(body: unknown) {
      sent.body = body;
      sent.withCredentials = this.withCredentials;
      this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 } as ProgressEvent);
      if (failWith === 'error') {
        this.onerror?.();
        return;
      }
      this.status = status;
      this.onload?.();
    }
  }
  vi.stubGlobal('XMLHttpRequest', FakeRequest);
  return sent;
}

describe('putToStorage', () => {
  it('PUTs the file with its type, real progress and no cookies or token', async () => {
    const sent = fakeXhr(200);
    const progress: number[] = [];
    const file = video();
    await putToStorage(TICKET, file, { onProgress: (f) => progress.push(f) });
    expect(sent).toMatchObject({
      method: 'PUT',
      url: TICKET.uploadUrl,
      headers: { 'Content-Type': 'video/mp4' },
      body: file,
      withCredentials: false,
    });
    expect(Object.keys(sent.headers)).not.toContain('Authorization');
    expect(progress).toEqual([0.5]);
  });

  it('reports a refused or failed PUT so the upload can go the other way', async () => {
    fakeXhr(403);
    await expect(putToStorage(TICKET, video(), {})).rejects.toMatchObject({
      status: 403,
      code: DIRECT_PUT_FAILED,
    });
    fakeXhr(0, 'error');
    await expect(putToStorage(TICKET, video(), {})).rejects.toMatchObject({
      status: 0,
      code: DIRECT_PUT_FAILED,
    });
  });

  it('does not start when already cancelled', async () => {
    const sent = fakeXhr(200);
    const controller = new AbortController();
    controller.abort();
    await expect(
      putToStorage(TICKET, video(), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(sent.body).toBeUndefined();
  });
});

const uploading = (overrides: Partial<DraftMedia> = {}): DraftMedia => ({
  id: 'media-1',
  kind: 'video',
  src: 'blob:clip',
  alt: '',
  sizeBytes: 3,
  status: 'uploading',
  progress: 40,
  isObjectUrl: true,
  crop: DEFAULT_CROP,
  ...overrides,
});

describe('Finishing after 100%', () => {
  it('moves a sent file to Finishing, and back to progress if it starts again', () => {
    const draft = { ...EMPTY_POST_DRAFT, media: [uploading()] };
    const sent = postDraftReducer(draft, { type: 'sent', id: 'media-1' });
    expect(sent.media[0]).toMatchObject({ status: 'uploading', progress: 100, isFinishing: true });
    const again = postDraftReducer(sent, { type: 'progress', id: 'media-1', progress: 0 });
    expect(again.media[0]).toMatchObject({ progress: 0, isFinishing: false });
    const failed = postDraftReducer(sent, { type: 'fail', id: 'media-1' });
    expect(failed.media[0]).toMatchObject({ status: 'failed', isFinishing: false });
    const done = postDraftReducer(sent, { type: 'uploaded', id: 'media-1', uploadId: 'u' });
    expect(done.media[0]).toMatchObject({ status: 'ready', isFinishing: false });
    // Only files still uploading can be finishing.
    expect(postDraftReducer(done, { type: 'sent', id: 'media-1' }).media[0]).toMatchObject({
      status: 'ready',
      isFinishing: false,
    });
  });

  it('shows Finishing with a moving bar on the tile instead of a frozen 100%', () => {
    const tile = (item: DraftMedia) => (
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <ul>
          <MediaTile
            item={item}
            index={0}
            total={1}
            onOpen={() => undefined}
            onRemove={() => undefined}
            onMove={() => undefined}
            onDragStartTile={() => undefined}
            onDropTile={() => undefined}
            onRatio={() => undefined}
          />
        </ul>
      </NextIntlClientProvider>
    );
    const { rerender } = render(tile(uploading({ progress: 99 })));
    expect(screen.getByText('99%')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('99');

    rerender(tile(uploading({ progress: 100, isFinishing: true })));
    expect(screen.queryByText('100%')).toBeNull();
    expect(screen.getByText('Finishing…')).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: 'Finishing…' });
    expect(bar.getAttribute('aria-valuenow')).toBeNull();
    expect(bar.firstElementChild?.className).toContain('animate-indeterminate');
    expect(bar.firstElementChild?.className).toContain('motion-reduce:animate-none');
    expect(screen.getByRole('button', { name: 'Finishing video 1' })).toBeTruthy();
  });

  it('shows Finishing your reel after 100%, without Cancel upload', () => {
    const noop = () => undefined;
    // The reel details read your posting status, so they need a query client (never fetched).
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const step = (progress: number, isFinishing: boolean) => (
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en-GB" messages={messages}>
          <ReelDetailsStep
            draft={{
              ...EMPTY_REEL_DRAFT,
              video: {
                src: 'blob:clip',
                poster: '',
                name: 'clip.mp4',
                durationSeconds: 30,
                isObjectUrl: true,
              },
              end: 30,
            }}
            titleId="reel-title"
            stills={[]}
            frames={null}
            isSharing
            uploadProgress={progress}
            isUploadFinishing={isFinishing}
            onBack={noop}
            onRequestClose={noop}
            onCancel={noop}
            onShare={noop}
            onCaption={noop}
            onCover={noop}
            onOpenCoverSheet={noop}
            onAudience={noop}
            onComments={noop}
            onTrim={noop}
          />
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
    const { rerender } = render(step(64, false));
    expect(screen.getByText('Uploading your reel 64%')).toBeTruthy();
    rerender(step(100, true));
    expect(screen.queryByText(/Uploading your reel/)).toBeNull();
    expect(screen.getByText('Finishing your reel…')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Finishing your reel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel upload' })).toBeNull();
  });
});
