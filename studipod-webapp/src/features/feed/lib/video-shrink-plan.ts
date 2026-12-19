/**
 * The decisions behind preparing a video before it uploads (see video-shrink.ts), kept pure
 * so they are tested on their own: whether to convert it, to what size and bitrate, and how
 * long converting may take before the original is sent instead.
 */

/** The longest side after converting: 720p-class, sharp on a phone and on a feed card. */
export const VIDEO_MAX_SIDE = 1280;
export const VIDEO_BITRATE = 2_500_000;
export const AUDIO_BITRATE = 128_000;
/** Videos this small upload quickly as they are. */
export const SMALL_VIDEO_BYTES = 4 * 1024 * 1024;
/**
 * A file whose bitrate is already about what converting would give (with some room) is not
 * worth converting: it would barely shrink and lose a little quality.
 */
const WORTH_CONVERTING_BITRATE = (VIDEO_BITRATE + AUDIO_BITRATE) * 1.3;
/** The converted copy must save at least this much, or the original goes. */
export const MIN_SAVING = 0.15;
/** Converting gets at least this long, and never more than the most. */
const MIN_TIME_CAP_MS = 20_000;
const MAX_TIME_CAP_MS = 120_000;
/** Allowed time per second of video (conversion usually runs several times faster). */
const TIME_CAP_MS_PER_SECOND = 1_000;
/** After this long the pace is known well enough to tell whether it will finish in time. */
export const PACE_CHECK_AFTER_MS = 4_000;

export type VideoFacts = {
  sizeBytes: number;
  /** Seconds; 0 or less when the browser couldn't tell. */
  durationSeconds: number;
  /** As displayed (after rotation). */
  width: number;
  height: number;
  /** Whether the file's index (`moov`) already comes before its media. */
  isFastStart: boolean;
};

export type Preparation =
  /** Convert to H.264 + AAC at `width` x `height`. */
  | { kind: 'convert'; width: number; height: number }
  /** Send the original, moving its index to the front first. */
  | { kind: 'fastStart' }
  /** Send the original as it is. */
  | { kind: 'original' };

/** `width` x `height` fitted inside `maxSide`, rounded to even numbers (H.264 needs them). */
export function fitVideo(
  width: number,
  height: number,
  maxSide = VIDEO_MAX_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  const even = (value: number) => Math.max(2, Math.round((value * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

/** Bits per second of the whole file; Infinity when its length isn't known. */
export function fileBitrate(sizeBytes: number, durationSeconds: number): number {
  return durationSeconds > 0 ? (sizeBytes * 8) / durationSeconds : Number.POSITIVE_INFINITY;
}

/**
 * Convert big, high-bitrate videos when this browser can; otherwise send the original, fast
 * started when it isn't already.
 */
export function choosePreparation(facts: VideoFacts, canConvert: boolean): Preparation {
  const keep: Preparation = facts.isFastStart ? { kind: 'original' } : { kind: 'fastStart' };
  if (!canConvert || facts.width <= 0 || facts.height <= 0) return keep;
  if (facts.sizeBytes <= SMALL_VIDEO_BYTES) return keep;
  const isLarge = Math.max(facts.width, facts.height) > VIDEO_MAX_SIDE;
  const isHeavy = fileBitrate(facts.sizeBytes, facts.durationSeconds) > WORTH_CONVERTING_BITRATE;
  if (!isLarge && !isHeavy) return keep;
  return { kind: 'convert', ...fitVideo(facts.width, facts.height) };
}

/** How long converting `seconds` of video may take before the original is sent. */
export function conversionTimeCapMs(seconds: number): number {
  const wanted = seconds > 0 ? seconds * TIME_CAP_MS_PER_SECOND : MAX_TIME_CAP_MS;
  return Math.min(MAX_TIME_CAP_MS, Math.max(MIN_TIME_CAP_MS, wanted));
}

/** Whether, at this pace, converting will run past the cap (checked once the pace is known). */
export function isTooSlow(elapsedMs: number, progress: number, capMs: number): boolean {
  if (elapsedMs >= capMs) return true;
  if (elapsedMs < PACE_CHECK_AFTER_MS) return false;
  if (progress <= 0) return true;
  return elapsedMs / progress > capMs;
}

/** Whether the converted copy is worth sending instead of the original. */
export function isWorthSending(convertedBytes: number, originalBytes: number): boolean {
  return convertedBytes > 0 && convertedBytes <= originalBytes * (1 - MIN_SAVING);
}
