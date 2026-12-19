'use client';

import { useCallback, useEffect, useReducer, useRef } from 'react';

import { isFeedLive } from '../../api';

import {
  DEFAULT_CROP,
  formatDuration,
  isTooBig,
  localId,
  mediaKindOf,
  type DraftMedia,
  type Notice,
} from './composer-model';
import { failedStatus, isAbort, uploadFile } from './live-upload';
import { postDraftReducer, type PostDraft } from './post-draft';
import { readVideo } from './video-frames';

/** The sample's pretend upload: about 1.2 seconds from 0 to 100%. */
const UPLOAD_TICK_MS = 90;
const UPLOAD_STEP = 8;

/** Turns chosen files into post items, explaining the first file that can't be used. */
export function filesToMedia(files: readonly File[]): {
  items: DraftMedia[];
  notice: Notice | null;
} {
  let notice: Notice | null = null;
  const items: DraftMedia[] = [];
  for (const file of files) {
    const kind = mediaKindOf(file.type);
    if (!kind) {
      notice ??= { type: 'wrongType', name: file.name };
      continue;
    }
    const tooBig = isTooBig(kind, file.size);
    items.push({
      id: localId('media'),
      kind,
      src: URL.createObjectURL(file),
      alt: '',
      sizeBytes: file.size,
      status: tooBig ? 'tooBig' : 'uploading',
      progress: 0,
      isObjectUrl: true,
      crop: DEFAULT_CROP,
      file,
    });
  }
  return { items, notice };
}

/**
 * Uploads every file waiting to upload, one request each with its real progress (with the
 * API). Removing a file, or closing the composer, stops its upload.
 */
function useLiveUploads(
  media: PostDraft['media'],
  dispatch: (action: Parameters<typeof postDraftReducer>[1]) => void,
  isLive: boolean,
) {
  const running = useRef(new Map<string, AbortController>());

  useEffect(() => {
    if (!isLive) return;
    for (const item of media) {
      if (item.status !== 'uploading' || !item.file || running.current.has(item.id)) continue;
      const controller = new AbortController();
      running.current.set(item.id, controller);
      uploadFile({
        file: item.file,
        kind: item.kind,
        src: item.src,
        signal: controller.signal,
        onPreparing: (progress) => dispatch({ type: 'preparing', id: item.id, progress }),
        onProgress: (progress) => dispatch({ type: 'progress', id: item.id, progress }),
        onSent: () => dispatch({ type: 'sent', id: item.id }),
      })
        .then((uploaded) => dispatch({ type: 'uploaded', id: item.id, uploadId: uploaded.id }))
        .catch((error: unknown) => {
          if (isAbort(error) || controller.signal.aborted) return;
          dispatch(
            failedStatus(error) === 'tooBig'
              ? { type: 'tooBig', id: item.id }
              : { type: 'fail', id: item.id },
          );
        })
        .finally(() => {
          if (running.current.get(item.id) === controller) running.current.delete(item.id);
        });
    }
    // Files no longer in the post stop uploading.
    for (const [id, controller] of running.current) {
      if (!media.some((item) => item.id === id)) {
        controller.abort();
        running.current.delete(id);
      }
    }
  }, [media, dispatch, isLive]);

  useEffect(() => {
    const uploads = running.current;
    return () => {
      uploads.forEach((controller) => controller.abort());
      uploads.clear();
    };
  }, []);
}

/**
 * A post being written: the draft, its uploads (real with the API, pretend on the sample),
 * and the object URLs of chosen files. URLs are revoked when the composer closes, except
 * those of a post shared on the sample (the Feed shows them from then on).
 */
export function usePostDraft(
  initial: PostDraft,
  isUploadPaused = false,
  /** Edit post with the API: the size (crop and shape) can't change; the files can. */
  isSizeLocked = false,
) {
  const [draft, dispatch] = useReducer(postDraftReducer, initial);
  const urls = useRef(new Set<string>());
  const kept = useRef(new Set<string>());
  const isLive = isFeedLive();
  const isUploading = draft.media.some((item) => item.status === 'uploading');
  useLiveUploads(draft.media, dispatch, isLive);

  useEffect(() => {
    if (isLive || !isUploading || isUploadPaused) return undefined;
    const timer = window.setInterval(
      () => dispatch({ type: 'tick', step: UPLOAD_STEP }),
      UPLOAD_TICK_MS,
    );
    return () => window.clearInterval(timer);
  }, [isLive, isUploading, isUploadPaused]);

  useEffect(() => {
    const created = urls.current;
    const keep = kept.current;
    return () => {
      created.forEach((url) => {
        if (!keep.has(url)) URL.revokeObjectURL(url);
      });
    };
  }, []);

  const addFiles = useCallback((files: readonly File[]) => {
    const { items, notice } = filesToMedia(files);
    items.forEach((item) => urls.current.add(item.src));
    dispatch({ type: 'add', items, notice });
    items
      .filter((item) => item.kind === 'video')
      .forEach((item) => {
        void readVideo(item.src, [0]).then((info) => {
          if (!info) return;
          dispatch({
            type: 'video',
            id: item.id,
            poster: info.frames[0] ?? null,
            duration: formatDuration(info.durationSeconds),
          });
        });
      });
    return items.length;
  }, []);

  const remove = useCallback((item: DraftMedia) => {
    dispatch({ type: 'remove', id: item.id });
    if (item.isObjectUrl) {
      URL.revokeObjectURL(item.src);
      urls.current.delete(item.src);
    }
  }, []);

  /** Keeps these URLs alive after closing: they now belong to a shared post. */
  const keepUrls = useCallback((items: readonly DraftMedia[]) => {
    items.forEach((item) => kept.current.add(item.src));
  }, []);

  return { draft, dispatch, addFiles, remove, keepUrls, isSizeLocked };
}

export type PostDraftControls = ReturnType<typeof usePostDraft>;
