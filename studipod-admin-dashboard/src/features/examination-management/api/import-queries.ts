'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { loadImportsApi, type RunImportInput } from './imports';
import { catalogueKeys } from './queries';

const importKeys = {
  recent: () => [...catalogueKeys.all, 'imports'] as const,
  skipped: (id: string, page: number, pageSize: number) =>
    [...importKeys.recent(), id, 'skipped', page, pageSize] as const,
};

/** Recent imports, newest first. */
export const useRecentImports = () =>
  useQuery({
    queryKey: importKeys.recent(),
    queryFn: async () => (await loadImportsApi()).listImports(),
  });

/**
 * One page of an import's skipped rows. The page shown stays while the next one loads,
 * so the dialog doesn't jump. An import never changes, so a page is kept once read.
 */
export const useSkippedRows = (id: string, page: number, pageSize: number) =>
  useQuery({
    queryKey: importKeys.skipped(id, page, pageSize),
    queryFn: async () => (await loadImportsApi()).listSkipped(id, page, pageSize),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });

/** Imports the checked rows, then refreshes the catalogue lists and the history. */
export function useRunImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RunImportInput) => (await loadImportsApi()).runImport(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: catalogueKeys.all }),
  });
}
