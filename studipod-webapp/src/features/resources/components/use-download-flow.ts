'use client';

import { useTranslations } from 'next-intl';

import type { Resource } from '../api';
import { openDownload, useDownloadResource } from '../hooks/use-resources';
import { useResourceToasts } from './resource-bits';

/**
 * Download from a card or the resource's page: asks for the signed link, then navigates to
 * it so the device saves the file. The count on screen follows the server's.
 */
export function useDownloadFlow(navigate: (url: string) => void = openDownload) {
  const t = useTranslations('Resources.toasts');
  const toasts = useResourceToasts();
  const download = useDownloadResource(navigate);
  return {
    pendingId: download.isPending ? (download.variables ?? null) : null,
    start: (resource: Pick<Resource, 'id'>) =>
      download.mutate(resource.id, {
        onSuccess: (link) =>
          toasts.success(
            'download',
            t('downloadTitle'),
            t('downloadBody', { fileName: link.fileName }),
          ),
        onError: (error) => toasts.failed('download', error),
      }),
  };
}
