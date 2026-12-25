'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import { isApiError } from '@/lib/api/api-error';

import {
  loadResourcesApi,
  type LibraryQuery,
  type NewResource,
  type Resource,
  type ResourceChange,
  type ResourcePage,
  type ResourceReport,
} from '../api';

export const resourcesKeys = {
  all: ['resources'] as const,
  lists: ['resources', 'list'] as const,
  list: (query: LibraryQuery) => ['resources', 'list', query] as const,
  options: ['resources', 'options'] as const,
  mine: (page: number) => ['resources', 'mine', page] as const,
  mineAll: ['resources', 'mine'] as const,
  detail: (id: string) => ['resources', 'detail', id] as const,
};

const STALE_MS = 30_000;

/** One more try for network and server failures; never for "not found" and the like. */
const retryOnce = (failures: number, error: unknown) =>
  failures < 1 && (!isApiError(error) || error.isRetryable);
const api = () => loadResourcesApi();

export function useResourceLibrary(query: LibraryQuery, { enabled = true } = {}) {
  return useQuery({
    queryKey: resourcesKeys.list(query),
    enabled,
    queryFn: async () => (await api()).list(query),
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}

export function useResourceOptions() {
  return useQuery({
    queryKey: resourcesKeys.options,
    queryFn: async () => (await api()).options(),
    staleTime: 5 * 60_000,
    retry: retryOnce,
  });
}

export function useMyResources(page: number) {
  return useQuery({
    queryKey: resourcesKeys.mine(page),
    queryFn: async () => (await api()).mine(page),
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}

export function useResource(id: string) {
  return useQuery({
    queryKey: resourcesKeys.detail(id),
    queryFn: async () => (await api()).detail(id),
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}

/** Puts a changed resource everywhere it is shown: lists, My uploads and its page. */
export function patchResource(
  client: QueryClient,
  id: string,
  change: (resource: Resource) => Resource,
): void {
  const patchPage = (page: ResourcePage | undefined) =>
    page
      ? { ...page, items: page.items.map((item) => (item.id === id ? change(item) : item)) }
      : page;
  client.setQueriesData<ResourcePage>({ queryKey: resourcesKeys.lists }, patchPage);
  client.setQueriesData<ResourcePage>({ queryKey: resourcesKeys.mineAll }, patchPage);
  client.setQueryData<Resource>(resourcesKeys.detail(id), (resource) =>
    resource ? change(resource) : resource,
  );
}

/**
 * Adds a resource: the file goes straight to storage (with progress), then the API checks
 * it and creates the resource.
 */
export function useAddResource() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      details,
      onProgress,
      signal,
    }: {
      file: File;
      details: Omit<NewResource, 'uploadId'>;
      onProgress: (fraction: number) => void;
      signal?: AbortSignal;
    }) => {
      const resources = await api();
      const ticket = await resources.startUpload({
        fileName: file.name,
        sizeBytes: file.size,
        ...(file.type ? { contentType: file.type } : {}),
      });
      await resources.putFile(ticket, file, { onProgress, ...(signal ? { signal } : {}) });
      return resources.create({ ...details, uploadId: ticket.id });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: resourcesKeys.all }),
  });
}

export function useUpdateResource() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, change }: { id: string; change: ResourceChange }) =>
      (await api()).update(id, change),
    onSuccess: (resource) => patchResource(client, resource.id, () => resource),
  });
}

export function useDeleteResource() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api()).remove(id),
    onSuccess: (_result, id) => {
      client.removeQueries({ queryKey: resourcesKeys.detail(id) });
      void client.invalidateQueries({ queryKey: resourcesKeys.lists });
      void client.invalidateQueries({ queryKey: resourcesKeys.mineAll });
    },
  });
}

/** Opens the signed link so the browser saves the file; the shown count follows. */
export function useDownloadResource(navigate: (url: string) => void = openDownload) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api()).download(id),
    onSuccess: (link, id) => {
      patchResource(client, id, (resource) => ({ ...resource, downloadCount: link.downloadCount }));
      navigate(link.url);
    },
  });
}

/**
 * Navigates to the signed link: it answers with "attachment", so the page stays and phones,
 * tablets and laptops save the file. The file never passes through the page's memory.
 */
export function openDownload(url: string): void {
  window.location.assign(url);
}

export function useReportResource() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, report }: { id: string; report: ResourceReport }) =>
      (await api()).report(id, report),
    onSuccess: (_result, { id }) =>
      patchResource(client, id, (resource) => ({ ...resource, isReported: true })),
  });
}
