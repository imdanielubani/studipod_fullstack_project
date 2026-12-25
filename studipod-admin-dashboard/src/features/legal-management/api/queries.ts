'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { LegalDetail, PublishInput, SaveDraftInput } from './contract';
import { loadLegalApi } from './index';

/** Query keys for Admin & Security › Legal documents. */
export const legalKeys = {
  all: ['legal-documents'] as const,
  list: () => [...legalKeys.all, 'list'] as const,
  document: (key: string) => [...legalKeys.all, 'document', key] as const,
  versions: (key: string, page: number) => [...legalKeys.all, 'versions', key, page] as const,
  version: (key: string, version: number) => [...legalKeys.all, 'version', key, version] as const,
};

const api = loadLegalApi;

export const useLegalDocuments = () =>
  useQuery({ queryKey: legalKeys.list(), queryFn: async () => (await api()).list() });

export const useLegalDocument = (key: string) =>
  useQuery({ queryKey: legalKeys.document(key), queryFn: async () => (await api()).get(key) });

export const useLegalVersions = (key: string, page: number, enabled = true) =>
  useQuery({
    queryKey: legalKeys.versions(key, page),
    queryFn: async () => (await api()).versions(key, page),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useLegalVersion = (key: string, version: number | null) =>
  useQuery({
    queryKey: legalKeys.version(key, version ?? 0),
    queryFn: async () => (await api()).version(key, version ?? 0),
    enabled: version !== null,
  });

/** Puts the saved document in the cache and refreshes the list and history. */
function useStore() {
  const queryClient = useQueryClient();
  return (detail: LegalDetail) => {
    queryClient.setQueryData(legalKeys.document(detail.key), detail);
    void queryClient.invalidateQueries({ queryKey: legalKeys.list() });
    void queryClient.invalidateQueries({ queryKey: [...legalKeys.all, 'versions', detail.key] });
  };
}

export const useSaveLegalDraft = () => {
  const store = useStore();
  return useMutation({
    mutationFn: async ({ key, input }: { key: string; input: SaveDraftInput }) =>
      (await api()).saveDraft(key, input),
    onSuccess: store,
  });
};

export const useStartLegalPublish = () =>
  useMutation({
    mutationFn: async ({ key, input }: { key: string; input: PublishInput }) =>
      (await api()).startPublish(key, input),
  });

export const useConfirmLegalPublish = () => {
  const store = useStore();
  return useMutation({
    mutationFn: async ({ challengeId, code }: { challengeId: string; code: string }) =>
      (await api()).confirmPublish(challengeId, code),
    onSuccess: store,
  });
};

export const useResendLegalCode = () =>
  useMutation({ mutationFn: async (challengeId: string) => (await api()).resendCode(challengeId) });

export const useRestoreLegalVersion = () => {
  const store = useStore();
  return useMutation({
    mutationFn: async ({
      key,
      version,
      revision,
    }: {
      key: string;
      version: number;
      revision: number;
    }) => (await api()).restore(key, version, revision),
    onSuccess: store,
  });
};
