import { convertVideo, probeVideo, type ConvertRequest } from './video-shrink-core';

/** Probes and converts videos off the page's thread, so the composer never freezes. */

export type VideoWorkerRequest =
  | { id: number; type: 'probe'; source: Blob }
  | { id: number; type: 'convert'; request: ConvertRequest }
  | { id: number; type: 'cancel' };

export type VideoWorkerReply =
  | { id: number; type: 'probe'; probe: Awaited<ReturnType<typeof probeVideo>> }
  | { id: number; type: 'progress'; fraction: number }
  | { id: number; type: 'done'; blob: Blob | null };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<VideoWorkerRequest>) => void) | null;
  postMessage: (message: VideoWorkerReply) => void;
};

const running = new Map<number, AbortController>();

scope.onmessage = (event) => {
  const message = event.data;
  if (message.type === 'cancel') {
    running.get(message.id)?.abort();
    return;
  }
  if (message.type === 'probe') {
    void probeVideo(message.source)
      .catch(() => null)
      .then((probe) => scope.postMessage({ id: message.id, type: 'probe', probe }));
    return;
  }
  const controller = new AbortController();
  running.set(message.id, controller);
  void convertVideo(
    message.request,
    (fraction) => scope.postMessage({ id: message.id, type: 'progress', fraction }),
    controller.signal,
  )
    .catch(() => null)
    .then((blob) => {
      running.delete(message.id);
      scope.postMessage({ id: message.id, type: 'done', blob });
    });
};
