import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_CROP, type DraftMedia } from '@/features/feed/components/composer/composer-model';
import { MediaTile } from '@/features/feed/components/composer/media-tiles';
import { EMPTY_POST_DRAFT, postDraftReducer } from '@/features/feed/components/composer/post-draft';
import { ReelDetailsStep } from '@/features/feed/components/composer/reel-details-step';
import { EMPTY_REEL_DRAFT } from '@/features/feed/components/composer/reel-draft';
import { planFastStart } from '@/features/feed/lib/mp4-fast-start';
import type { VideoProbe } from '@/features/feed/lib/video-shrink-core';
import { prepareVideo, type VideoEngine } from '@/features/feed/lib/video-shrink';
import {
  PACE_CHECK_AFTER_MS,
  SMALL_VIDEO_BYTES,
  VIDEO_MAX_SIDE,
  choosePreparation,
  conversionTimeCapMs,
  fitVideo,
  isTooSlow,
  isWorthSending,
} from '@/features/feed/lib/video-shrink-plan';
import { messages } from '@/i18n/messages';

import { concat, phoneRecording, readerOf } from './mp4-fixture';

const MB = 1024 * 1024;

/** A phone recording (moov at the end) padded to `bytes` with a trailing free box. */
function phoneFile(bytes = 20 * MB, name = 'IMG_0042.MOV', type = 'video/quicktime'): File {
  const { file } = phoneRecording();
  const padding = new Uint8Array(Math.max(8, bytes - file.length));
  new DataView(padding.buffer).setUint32(0, padding.length);
  padding.set([0x66, 0x72, 0x65, 0x65], 4);
  return new File([concat([file, padding]).slice()], name, {
    type,
    lastModified: 1_700_000_000_000,
  });
}

const PHONE_PROBE: VideoProbe = {
  durationSeconds: 12,
  width: 1080,
  height: 1920,
  canConvert: true,
};

function engine(overrides: Partial<VideoEngine> = {}): VideoEngine & {
  probe: ReturnType<typeof vi.fn>;
  convert: ReturnType<typeof vi.fn>;
} {
  return {
    probe: vi.fn(() => Promise.resolve(PHONE_PROBE)),
    convert: vi.fn((_request, onProgress: (fraction: number) => void) => {
      onProgress(0.5);
      onProgress(1);
      return Promise.resolve(new Blob([new Uint8Array(3 * MB)], { type: 'video/mp4' }));
    }),
    ...overrides,
  } as never;
}

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

describe('Preparing a video: the decisions', () => {
  it('fits the longest side inside 1280 px with even sides, keeping the shape', () => {
    expect(fitVideo(1080, 1920)).toEqual({ width: 720, height: 1280 });
    expect(fitVideo(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(fitVideo(721, 1281)).toEqual({ width: 720, height: 1280 });
    expect(fitVideo(640, 360)).toEqual({ width: 640, height: 360 });
    expect(VIDEO_MAX_SIDE).toBe(1280);
  });

  it('converts big or heavy videos the browser can convert', () => {
    const facts = {
      sizeBytes: 40 * MB,
      durationSeconds: 20,
      width: 1080,
      height: 1920,
      isFastStart: false,
    };
    expect(choosePreparation(facts, true)).toEqual({ kind: 'convert', width: 720, height: 1280 });
    // 720p but 16 Mbps: still worth converting.
    expect(choosePreparation({ ...facts, width: 720, height: 1280 }, true)).toMatchObject({
      kind: 'convert',
    });
  });

  it('sends the original (fast started when needed) when converting cannot help', () => {
    const facts = {
      sizeBytes: 40 * MB,
      durationSeconds: 20,
      width: 1080,
      height: 1920,
      isFastStart: false,
    };
    expect(choosePreparation(facts, false)).toEqual({ kind: 'fastStart' });
    expect(choosePreparation({ ...facts, isFastStart: true }, false)).toEqual({ kind: 'original' });
    expect(choosePreparation({ ...facts, sizeBytes: SMALL_VIDEO_BYTES }, true)).toEqual({
      kind: 'fastStart',
    });
    // 720p at about 2.4 Mbps: already what converting would give.
    expect(
      choosePreparation(
        { sizeBytes: 6 * MB, durationSeconds: 20, width: 720, height: 1280, isFastStart: true },
        true,
      ),
    ).toEqual({ kind: 'original' });
    expect(choosePreparation({ ...facts, width: 0, height: 0 }, true)).toEqual({
      kind: 'fastStart',
    });
  });

  it('caps the time converting may take, and gives up early at a slow pace', () => {
    expect(conversionTimeCapMs(5)).toBe(20_000);
    expect(conversionTimeCapMs(60)).toBe(60_000);
    expect(conversionTimeCapMs(600)).toBe(120_000);
    expect(conversionTimeCapMs(0)).toBe(120_000);
    const cap = 20_000;
    expect(isTooSlow(PACE_CHECK_AFTER_MS - 1, 0, cap)).toBe(false);
    expect(isTooSlow(PACE_CHECK_AFTER_MS, 0, cap)).toBe(true);
    expect(isTooSlow(5_000, 0.5, cap)).toBe(false);
    expect(isTooSlow(5_000, 0.2, cap)).toBe(true);
    expect(isTooSlow(cap, 0.99, cap)).toBe(true);
  });

  it('only sends a converted copy that saves enough', () => {
    expect(isWorthSending(3 * MB, 20 * MB)).toBe(true);
    expect(isWorthSending(18 * MB, 20 * MB)).toBe(false);
    expect(isWorthSending(0, 20 * MB)).toBe(false);
  });
});

describe('Preparing a video before upload', () => {
  it('converts a big phone video to a smaller MP4, reporting progress', async () => {
    const source = phoneFile();
    const conv = engine();
    const onProgress = vi.fn();
    const prepared = await prepareVideo(source, {
      engine: conv,
      canUseWebCodecs: true,
      onProgress,
    });
    expect(prepared.how).toBe('converted');
    expect(prepared.isTrimmed).toBe(false);
    expect(prepared.file).toMatchObject({ name: 'IMG_0042.mp4', type: 'video/mp4', size: 3 * MB });
    expect(conv.convert).toHaveBeenCalledWith(
      { source, width: 720, height: 1280 },
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(onProgress.mock.calls.map(([fraction]) => fraction)).toEqual([0.5, 1]);
  });

  it('converts only the trimmed part of a reel', async () => {
    const conv = engine();
    const prepared = await prepareVideo(phoneFile(), {
      engine: conv,
      canUseWebCodecs: true,
      trim: { start: 2, end: 9.5 },
    });
    expect(prepared).toMatchObject({ how: 'converted', isTrimmed: true });
    expect(conv.convert.mock.calls[0]?.[0]).toMatchObject({ trim: { start: 2, end: 9.5 } });
  });

  it('without WebCodecs, sends the original with its index moved to the front', async () => {
    const source = phoneFile();
    const conv = engine();
    const prepared = await prepareVideo(source, { engine: conv, canUseWebCodecs: false });
    expect(conv.probe).not.toHaveBeenCalled();
    expect(prepared).toMatchObject({ how: 'fastStart', isTrimmed: false });
    expect(prepared.file).toMatchObject({
      name: source.name,
      type: source.type,
      size: source.size,
    });
    const bytes = await bytesOf(prepared.file);
    expect(await planFastStart(bytes.length, readerOf(bytes))).toEqual({ kind: 'ready' });
  });

  it.each([
    [
      'the codec cannot be encoded here',
      { probe: () => Promise.resolve({ ...PHONE_PROBE, canConvert: false }) },
    ],
    ['the file cannot be read', { probe: () => Promise.resolve(null) }],
    ['probing fails', { probe: () => Promise.reject(new Error('boom')) }],
    ['converting fails', { convert: () => Promise.resolve(null) }],
    ['converting throws', { convert: () => Promise.reject(new Error('encoder crashed')) }],
    [
      'the result is not smaller',
      { convert: () => Promise.resolve(new Blob([new Uint8Array(19 * MB)])) },
    ],
  ] as const)('sends the fast-started original when %s', async (_reason, overrides) => {
    const prepared = await prepareVideo(phoneFile(), {
      engine: engine(overrides as Partial<VideoEngine>),
      canUseWebCodecs: true,
    }).catch((error: unknown) => error);
    expect(prepared).toMatchObject({ how: 'fastStart', isTrimmed: false });
  });

  it('gives up converting when it would take too long, and sends the original', async () => {
    vi.useFakeTimers();
    try {
      let clock = 0;
      const slow = engine({
        convert: vi.fn(
          (_request, onProgress: (fraction: number) => void, signal: AbortSignal) =>
            new Promise<Blob | null>((resolve) => {
              signal.addEventListener('abort', () => resolve(null));
              clock = 5_000;
              onProgress(0.05);
            }),
        ),
      });
      const prepared = prepareVideo(phoneFile(), {
        engine: slow,
        canUseWebCodecs: true,
        now: () => clock,
      });
      await vi.runAllTimersAsync();
      await expect(prepared).resolves.toMatchObject({ how: 'fastStart' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps small fast-start videos and other types exactly as they are', async () => {
    const conv = engine();
    const small = new File([new Uint8Array(2 * MB)], 'clip.mp4', { type: 'video/mp4' });
    expect((await prepareVideo(small, { engine: conv, canUseWebCodecs: true })).file).toBe(small);
    const webm = new File([new Uint8Array(20 * MB)], 'clip.webm', { type: 'video/webm' });
    expect((await prepareVideo(webm, { engine: conv, canUseWebCodecs: true })).file).toBe(webm);
    expect(conv.convert).not.toHaveBeenCalled();
  });

  it('stops when the upload is cancelled', async () => {
    const controller = new AbortController();
    const conv = engine({
      convert: vi.fn(() => {
        controller.abort();
        return Promise.resolve(null);
      }),
    });
    await expect(
      prepareVideo(phoneFile(), { engine: conv, canUseWebCodecs: true, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});

// The reel details read your posting status, so they need a query client (never fetched here).
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrap = (node: React.ReactNode) => (
  <QueryClientProvider client={queryClient}>
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {node}
    </NextIntlClientProvider>
  </QueryClientProvider>
);

describe('Preparing, then uploading, then finishing', () => {
  it('moves a post tile from Preparing to its upload percentage', () => {
    const tile: DraftMedia = {
      id: 'v1',
      kind: 'video',
      src: 'blob:v1',
      alt: '',
      sizeBytes: 20 * MB,
      status: 'uploading',
      progress: 0,
      isObjectUrl: true,
      crop: DEFAULT_CROP,
    };
    let draft = postDraftReducer(EMPTY_POST_DRAFT, { type: 'add', items: [tile], notice: null });
    draft = postDraftReducer(draft, { type: 'preparing', id: 'v1', progress: 40 });
    expect(draft.media[0]).toMatchObject({ isPreparing: true, progress: 40 });
    const shown = (item: DraftMedia) =>
      render(
        wrap(
          <ul>
            <MediaTile
              item={item}
              index={0}
              total={1}
              onOpen={() => undefined}
              onMove={() => undefined}
              onDragStartTile={() => undefined}
              onDropTile={() => undefined}
              onRatio={() => undefined}
            />
          </ul>,
        ),
      );
    const preparing = shown(draft.media[0]!);
    expect(screen.getByText(messages.Feed.Composer.media.preparing)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Preparing video 1' })).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
    preparing.unmount();

    draft = postDraftReducer(draft, { type: 'progress', id: 'v1', progress: 12 });
    expect(draft.media[0]).toMatchObject({ isPreparing: false, progress: 12 });
    shown(draft.media[0]!);
    expect(screen.queryByText(messages.Feed.Composer.media.preparing)).toBeNull();
    expect(screen.getByText('12%')).toBeTruthy();

    draft = postDraftReducer(draft, { type: 'preparing', id: 'v1', progress: 10 });
    draft = postDraftReducer(draft, { type: 'sent', id: 'v1' });
    expect(draft.media[0]).toMatchObject({ isPreparing: false, isFinishing: true });
  });

  it('shows "Preparing your video" on a reel before "Uploading your reel"', () => {
    const props = {
      draft: {
        ...EMPTY_REEL_DRAFT,
        video: {
          src: 'blob:reel',
          poster: '',
          durationSeconds: 20,
          name: 'reel.mov',
          isObjectUrl: true,
        },
        end: 20,
      },
      titleId: 'reel-title',
      stills: [],
      frames: null,
      isSharing: true,
      onBack: () => undefined,
      onRequestClose: () => undefined,
      onShare: () => undefined,
      onCaption: () => undefined,
      onCover: () => undefined,
      onOpenCoverSheet: () => undefined,
      onAudience: () => undefined,
      onComments: () => undefined,
      onTrim: () => undefined,
    };
    const view = render(
      wrap(<ReelDetailsStep {...props} prepareProgress={30} uploadProgress={0} />),
    );
    expect(screen.getByText('Preparing your video 30%')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Preparing your video' })).toBeTruthy();
    expect(screen.queryByText(/Uploading your reel/)).toBeNull();
    view.rerender(wrap(<ReelDetailsStep {...props} prepareProgress={null} uploadProgress={45} />));
    expect(screen.getByText('Uploading your reel 45%')).toBeTruthy();
    expect(screen.queryByText(/Preparing your video/)).toBeNull();
  });
});
