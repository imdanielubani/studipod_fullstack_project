'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { loadImportsApi, type RunImportInput } from './imports';
import { catalogueKeys } from './queries';

const importKeys = { recent: () => [...catalogueKeys.all, 'imports'] as const };

/** Recent imports, newest first. */
export const useRecentImports = () =>
  useQuery({
    queryKey: importKeys.recent(),
    queryFn: async () => (await loadImportsApi()).listImports(),
  });

/** Imports the checked rows, then refreshes the catalogue lists and the history. */
export function useRunImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RunImportInput) => (await loadImportsApi()).runImport(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: catalogueKeys.all }),
  });
}
