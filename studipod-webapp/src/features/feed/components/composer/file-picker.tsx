'use client';

import { useRef, type DragEvent } from 'react';

/**
 * A hidden file input opened by a button ("choose files", Photo, Video). The input is
 * cleared after each pick so choosing the same file again still counts.
 */
export function useFilePicker(onFiles: (files: readonly File[]) => void) {
  const inputRef = useRef<HTMLInputElement>(null);

  const open = (accept: string, multiple = true) => {
    const input = inputRef.current;
    if (!input) return;
    input.accept = accept;
    input.multiple = multiple;
    input.click();
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      hidden
      tabIndex={-1}
      aria-hidden
      data-testid="composer-file-input"
      onChange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        if (files.length > 0) onFiles(files);
      }}
    />
  );

  return { open, input };
}

/** Our own tile drags carry this type, so dropping a tile never counts as adding files. */
export const TILE_DRAG_TYPE = 'application/x-studipod-media';

export function isFileDrag(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes('Files');
}

export function filesFromDrop(event: DragEvent): readonly File[] {
  return Array.from(event.dataTransfer.files);
}
