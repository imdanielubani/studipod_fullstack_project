import {
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  QTFF,
  Quality,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';

import { AUDIO_BITRATE, VIDEO_BITRATE } from './video-shrink-plan';

/**
 * Converting one video with Mediabunny (WebCodecs): H.264 video and AAC audio in an MP4
 * written with its index first ("fast start"), so it plays as soon as the first bytes
 * arrive. Runs in a worker (video-shrink.worker.ts) or, without one, on the page. The browser's
 * own encoder does the work, usually on the graphics chip.
 */

/** What the browser can tell about a video, and whether it can convert it. */
export type VideoProbe = {
  durationSeconds: number;
  width: number;
  height: number;
  canConvert: boolean;
};

export type ConvertRequest = {
  source: Blob;
  width: number;
  height: number;
  /** Only this part, in seconds of the original (the reel's trim). */
  trim?: { start: number; end: number };
};

const inputOf = (source: Blob) =>
  new Input({ source: new BlobSource(source), formats: [MP4, QTFF] });

/** Reads a video's length and size, and checks this browser can decode and encode it. */
export async function probeVideo(source: Blob): Promise<VideoProbe | null> {
  const input = inputOf(source);
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return null;
    const audio = await input.getPrimaryAudioTrack();
    const durationSeconds = await input.computeDuration();
    const width = video.displayWidth;
    const height = video.displayHeight;
    const checks = await Promise.all([
      video.canDecode(),
      canEncodeVideo('avc', { width, height, bitrate: VIDEO_BITRATE }),
      audio ? audio.canDecode() : true,
      audio ? canEncodeAudio('aac', { bitrate: AUDIO_BITRATE }) : true,
    ]);
    return { durationSeconds, width, height, canConvert: checks.every(Boolean) };
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}

/**
 * Converts the video; resolves with the new file's bytes, or null when it can't be done.
 * Aborting `signal` cancels it (resolves null).
 */
export async function convertVideo(
  request: ConvertRequest,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<Blob | null> {
  const input = inputOf(request.source);
  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target,
  });
  try {
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      showWarnings: false,
      video: {
        codec: 'avc',
        width: request.width,
        height: request.height,
        fit: 'contain',
        quality: new Quality({ bitrate: VIDEO_BITRATE }),
        forceTranscode: true,
      },
      audio: { codec: 'aac', quality: new Quality({ bitrate: AUDIO_BITRATE }) },
      ...(request.trim ? { trim: request.trim } : {}),
    });
    // A video track that can't be converted would leave a sound-only file.
    const hasVideo = conversion.utilizedTracks.some((track) => track.type === 'video');
    if (!conversion.isValid || !hasVideo || signal.aborted) return null;
    const cancel = () => void conversion.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    conversion.onProgress = (fraction) => onProgress(fraction);
    try {
      await conversion.execute();
    } finally {
      signal.removeEventListener('abort', cancel);
    }
    return target.buffer ? new Blob([target.buffer], { type: 'video/mp4' }) : null;
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}
