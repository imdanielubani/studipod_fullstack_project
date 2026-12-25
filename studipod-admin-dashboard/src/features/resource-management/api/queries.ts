'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  NewResourceInput,
  ResourceDetail,
  ResourceEdit,
  ResourceListQuery,
  ResourcesApi,
} from './contract';
import { openDownload } from '../lib/navigate';
import { loadResourcesApi } from './index';

/** Query keys for the Resource library screens. */
export const resourcesKeys = {
  all: ['resources'] as const,
  summary: () => [...resourcesKeys.all, 'summary'] as const,
  options: () => [...resourcesKeys.all, 'options'] as const,
  lists: () => [...resourcesKeys.all, 'list'] as const,
  list: (query: ResourceListQuery) => [...resourcesKeys.lists(), query] as const,
  resource: (id: string) => [...resourcesKeys.all, 'resource', id] as const,
  downloaders: (id: string, page: number) =>
    [...resourcesKeys.all, 'downloaders', id, page] as const,
};

/** The sidebar badge refreshes every minute. */
const SUMMARY_REFRESH_MS = 60_000;

export const useResourcesSummary = (enabled = true) =>
  useQuery({
    queryKey: resourcesKeys.summary(),
    queryFn: async () => (await loadResourcesApi()).getSummary(),
    enabled,
    refetchInterval: SUMMARY_REFRESH_MS,
  });

export const useResourceOptions = (enabled = true) =>
  useQuery({
    queryKey: resourcesKeys.options(),
    queryFn: async () => (await loadResourcesApi()).getOptions(),
    enabled,
  });

/** One page of resources. The previous page stays on screen while the next one loads. */
export const useResourceList = (query: ResourceListQuery, enabled = true) =>
  useQuery({
    queryKey: resourcesKeys.list(query),
    queryFn: async () => (await loadResourcesApi()).listResources(query),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useResource = (id: string, enabled = true) =>
  useQuery({
    queryKey: resourcesKeys.resource(id),
    queryFn: async () => (await loadResourcesApi()).getResource(id),
    enabled,
  });

export const useDownloaders = (id: string, page: number, enabled = true) =>
  useQuery({
    queryKey: resourcesKeys.downloaders(id, page),
    queryFn: async () => (await loadResourcesApi()).listDownloaders(id, page),
    placeholderData: keepPreviousData,
    enabled,
  });

export type ResourceChange =
  | { kind: 'remove' | 'restore'; id: string; reason: string }
  | { kind: 'edit'; id: string; edit: ResourceEdit }
  | { kind: 'resolve'; id: string; reportId: string; note: string };

function run(api: ResourcesApi, change: ResourceChange): Promise<ResourceDetail> {
  switch (change.kind) {
    case 'remove':
      return api.removeResource(change.id, change.reason);
    case 'restore':
      return api.restoreResource(change.id, change.reason);
    case 'edit':
      return api.updateResource(change.id, change.edit);
    case 'resolve':
      return api.resolveReport(change.id, change.reportId, change.note);
  }
}

/** Every change returns the resource as it is now; lists, counts and the badge refresh. */
export function useChangeResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: ResourceChange) => run(await loadResourcesApi(), change),
    onSuccess: (detail) => {
      queryClient.setQueryData(resourcesKeys.resource(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: resourcesKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: resourcesKeys.summary() });
    },
  });
}

export type AddResource = Omit<NewResourceInput, 'uploadId'> & {
  file: File;
  onProgress: (fraction: number) => void;
};

/** Start the upload, send the file to storage with progress, then create the resource. */
export function useAddResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, onProgress, ...input }: AddResource) => {
      const api = await loadResourcesApi();
      const ticket = await api.startUpload({
        fileName: file.name,
        sizeBytes: file.size,
        contentType: file.type,
      });
      await api.sendFile(ticket, file, onProgress);
      return api.createResource({ ...input, uploadId: ticket.id });
    },
    onSuccess: (detail) => {
      queryClient.setQueryData(resourcesKeys.resource(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: resourcesKeys.lists() });
    },
  });
}

/** Asks for a signed link and navigates to it, so the browser saves the file. */
export function useDownloadResource() {
  return useMutation({
    mutationFn: async (id: string) => {
      const link = await (await loadResourcesApi()).downloadLink(id);
      openDownload(link.url);
      return link;
    },
  });
}

/** After an exam or category is added inline, the choices reload. */
export function useRefreshResourceOptions() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: resourcesKeys.options() });
}
