import { drawSmaller, offscreenCanvas, type ShrinkRequest } from './photo-shrink-core';

/** Shrinks photos off the page's thread, so choosing photos never freezes the composer. */

type Job = { id: number; source: Blob; request: ShrinkRequest };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Job>) => void) | null;
  postMessage: (message: { id: number; blob: Blob | null }) => void;
};

scope.onmessage = (event) => {
  const { id, source, request } = event.data;
  drawSmaller(source, request, offscreenCanvas)
    .then((blob) => scope.postMessage({ id, blob }))
    .catch(() => scope.postMessage({ id, blob: null }));
};
